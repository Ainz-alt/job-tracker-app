package com.vivek.job_tracker;

import java.util.List;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class JobApplicationService {

    private final JobApplicationRepository repository;
    private final StatusHistoryRepository historyRepository;

    public JobApplicationService(JobApplicationRepository repository,
                                 StatusHistoryRepository historyRepository) {
        this.repository = repository;
        this.historyRepository = historyRepository;
    }

    public JobApplicationResponse create(JobApplicationRequest req) {
        return create(req, "MANUAL");
    }

    /** source is recorded in the status history, e.g. MANUAL or EMAIL. */
    public JobApplicationResponse create(JobApplicationRequest req, String source) {
        JobApplication a = new JobApplication();
        apply(a, req);
        JobApplication saved = repository.save(a);
        recordChange(saved.getId(), null, saved.getStatus(), source);
        return JobApplicationResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public List<JobApplicationResponse> list() {
        // Oldest first, matching the frontend appending new cards; id breaks timestamp ties.
        // Without an explicit order Postgres returns updated rows last, so cards jumped around.
        Sort.TypedSort<JobApplication> by = Sort.sort(JobApplication.class);
        Sort order = by.by(JobApplication::getCreatedAt).ascending()
                .and(by.by(JobApplication::getId).ascending());
        return repository.findAll(order)
                .stream().map(JobApplicationResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public JobApplicationResponse get(Long id) {
        return JobApplicationResponse.from(find(id));
    }

    public JobApplicationResponse update(Long id, JobApplicationRequest req) {
        JobApplication a = find(id);
        ApplicationStatus before = a.getStatus();
        apply(a, req);
        if (a.getStatus() != before) {
            recordChange(id, before, a.getStatus(), "MANUAL");
        }
        return JobApplicationResponse.from(a);
    }

    public JobApplicationResponse updateStatus(Long id, ApplicationStatus status) {
        JobApplication a = find(id);
        ApplicationStatus before = a.getStatus();
        a.setStatus(status);
        if (before != status) {
            recordChange(id, before, status, "MANUAL");
        }
        return JobApplicationResponse.from(a);
    }

    public JobApplicationResponse setStarred(Long id, boolean starred) {
        find(id); // 404 if missing
        repository.setStarred(id, starred);
        return JobApplicationResponse.from(find(id));
    }

    public void delete(Long id) {
        repository.delete(find(id));
    }

    @Transactional(readOnly = true)
    public List<StatusHistoryResponse> history(Long id) {
        find(id); // returns 404 if the application doesn't exist
        return historyRepository.findByApplicationIdOrderByChangedAtDesc(id)
                .stream().map(StatusHistoryResponse::from).toList();
    }

    private void recordChange(Long applicationId, ApplicationStatus from,
                              ApplicationStatus to, String source) {
        Statushistory h = new Statushistory();
        h.setApplicationId(applicationId);
        h.setFromStatus(from);
        h.setToStatus(to);
        h.setSource(source);
        historyRepository.save(h);
    }

    private JobApplication find(Long id) {
        return repository.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Application " + id + " not found"));
    }

    private void apply(JobApplication a, JobApplicationRequest r) {
        a.setCompany(r.company());
        a.setRole(r.role());
        a.setJobUrl(r.jobUrl());
        a.setLocation(r.location());
        a.setSalaryRange(r.salaryRange());
        if (r.status() != null) a.setStatus(r.status());
        a.setAppliedOn(r.appliedOn());
        a.setNotes(r.notes());
        a.setNextStep(r.nextStep() == null || r.nextStep().isBlank() ? null : r.nextStep().trim());
        a.setNextStepAt(r.nextStepAt());
        a.setFollowUpOn(r.followUpOn());
    }
}
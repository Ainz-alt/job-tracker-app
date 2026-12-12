package com.vivek.job_tracker;

import java.util.HashSet;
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

    public JobApplicationResponse create(Long userId, JobApplicationRequest req) {
        return create(userId, req, "MANUAL");
    }

    /** source is recorded in the status history, e.g. MANUAL or EMAIL. */
    public JobApplicationResponse create(Long userId, JobApplicationRequest req, String source) {
        JobApplication a = new JobApplication();
        a.setUserId(userId);
        apply(a, req);
        JobApplication saved = repository.save(a);
        recordChange(saved.getId(), null, saved.getStatus(), source);
        return JobApplicationResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public List<JobApplicationResponse> list(Long userId) {
        // Oldest first, matching the frontend appending new cards; id breaks timestamp ties.
        // Without an explicit order Postgres returns updated rows last, so cards jumped around.
        Sort.TypedSort<JobApplication> by = Sort.sort(JobApplication.class);
        Sort order = by.by(JobApplication::getCreatedAt).ascending()
                .and(by.by(JobApplication::getId).ascending());
        return repository.findByUserId(userId, order)
                .stream().map(JobApplicationResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public JobApplicationResponse get(Long userId, Long id) {
        return JobApplicationResponse.from(find(userId, id));
    }

    /** CSV import: every row or none, recorded in history as IMPORT. */
    public List<JobApplicationResponse> importAll(Long userId, ImportRequest req) {
        return req.items().stream().map(item -> {
            JobApplicationResponse created = create(userId, item.job(), "IMPORT");
            if (!item.starred()) return created;
            repository.setStarred(userId, List.of(created.id()), true);
            return JobApplicationResponse.from(find(userId, created.id()));
        }).toList();
    }

    public JobApplicationResponse update(Long userId, Long id, JobApplicationRequest req) {
        JobApplication a = find(userId, id);
        ApplicationStatus before = a.getStatus();
        apply(a, req);
        if (a.getStatus() != before) {
            recordChange(id, before, a.getStatus(), "MANUAL");
        }
        return JobApplicationResponse.from(a);
    }

    public JobApplicationResponse updateStatus(Long userId, Long id, ApplicationStatus status) {
        JobApplication a = find(userId, id);
        ApplicationStatus before = a.getStatus();
        a.setStatus(status);
        if (before != status) {
            recordChange(id, before, status, "MANUAL");
        }
        return JobApplicationResponse.from(a);
    }

    public JobApplicationResponse setStarred(Long userId, Long id, boolean starred) {
        find(userId, id); // 404 if missing or someone else's
        repository.setStarred(userId, List.of(id), starred);
        return JobApplicationResponse.from(find(userId, id));
    }

    /** Source recorded in status history when a job is marked ghosted. */
    static final String GHOSTED_SOURCE = "GHOSTED";

    /** All or nothing: an unknown id fails the whole request. Returns the updated jobs (none for DELETE). */
    public List<JobApplicationResponse> bulk(Long userId, BulkRequest req) {
        List<Long> ids = List.copyOf(new HashSet<>(req.ids()));
        List<JobApplication> apps = repository.findByUserIdAndIdIn(userId, ids);
        if (apps.size() != ids.size()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Some applications were not found");
        }
        switch (req.action()) {
            case DELETE -> {
                repository.deleteAll(apps);
                return List.of();
            }
            case STAR, UNSTAR -> {
                repository.setStarred(userId, ids, req.action() == BulkRequest.Action.STAR);
                apps = repository.findByUserIdAndIdIn(userId, ids);
            }
            case STATUS -> {
                if (req.status() == null) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "status is required");
                }
                apps.forEach(a -> move(a, req.status(), "MANUAL"));
            }
            case GHOSTED -> apps.forEach(a -> move(a, ApplicationStatus.REJECTED, GHOSTED_SOURCE));
        }
        return apps.stream().map(JobApplicationResponse::from).toList();
    }

    private void move(JobApplication a, ApplicationStatus to, String source) {
        ApplicationStatus before = a.getStatus();
        if (before == to) return;
        a.setStatus(to);
        recordChange(a.getId(), before, to, source);
    }

    public void delete(Long userId, Long id) {
        repository.delete(find(userId, id));
    }

    @Transactional(readOnly = true)
    public List<StatusHistoryResponse> history(Long userId, Long id) {
        find(userId, id); // 404 if missing or someone else's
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

    /** Someone else's job looks exactly like a missing one: 404, never 403. */
    private JobApplication find(Long userId, Long id) {
        return repository.findByIdAndUserId(id, userId).orElseThrow(() ->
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
        a.setNextStep(clean(r.nextStep()));
        a.setNextStepAt(r.nextStepAt());
        a.setFollowUpOn(r.followUpOn());
        a.setContactName(clean(r.contactName()));
        a.setContactEmail(clean(r.contactEmail()));
        a.setContactPhone(clean(r.contactPhone()));
        a.setContactUrl(clean(r.contactUrl()));
        a.setResumeVersion(clean(r.resumeVersion()));
    }

    /** Trimmed, with blank stored as null. */
    private static String clean(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
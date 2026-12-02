package com.vivek.job_tracker;

import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class JobApplicationService {

    private final JobApplicationRepository repository;

    public JobApplicationService(JobApplicationRepository repository) {
        this.repository = repository;
    }

    public JobApplicationResponse create(JobApplicationRequest req) {
        JobApplication a = new JobApplication();
        apply(a, req);
        return JobApplicationResponse.from(repository.save(a));
    }

    @Transactional(readOnly = true)
    public List<JobApplicationResponse> list() {
        return repository.findAll().stream().map(JobApplicationResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public JobApplicationResponse get(Long id) {
        return JobApplicationResponse.from(find(id));
    }

    public JobApplicationResponse update(Long id, JobApplicationRequest req) {
        JobApplication a = find(id);
        apply(a, req);
        return JobApplicationResponse.from(a);
    }

    public JobApplicationResponse updateStatus(Long id, ApplicationStatus status) {
        JobApplication a = find(id);
        a.setStatus(status);
        return JobApplicationResponse.from(a);
    }

    public void delete(Long id) {
        repository.delete(find(id));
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
    }
}
package com.vivek.job_tracker;

import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/applications")
public class JobApplicationController {

    private final JobApplicationService service;
    private final CurrentUser user;

    public JobApplicationController(JobApplicationService service, CurrentUser user) {
        this.service = service;
        this.user = user;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public JobApplicationResponse create(@Valid @RequestBody JobApplicationRequest req) {
        return service.create(user.id(), req);
    }

    @GetMapping
    public List<JobApplicationResponse> list() {
        return service.list(user.id());
    }

    @GetMapping("/{id}/history")
    public List<StatusHistoryResponse> history(@PathVariable Long id) {
        return service.history(user.id(), id);
    }

    @GetMapping("/{id}")
    public JobApplicationResponse get(@PathVariable Long id) {
        return service.get(user.id(), id);
    }

    @PutMapping("/{id}")
    public JobApplicationResponse update(@PathVariable Long id,
            @Valid @RequestBody JobApplicationRequest req) {
        return service.update(user.id(), id, req);
    }

    @PatchMapping("/{id}/status")
    public JobApplicationResponse updateStatus(@PathVariable Long id,
            @RequestParam ApplicationStatus status) {
        return service.updateStatus(user.id(), id, status);
    }

    @PatchMapping("/{id}/star")
    public JobApplicationResponse star(@PathVariable Long id, @RequestParam boolean starred) {
        return service.setStarred(user.id(), id, starred);
    }

    @PostMapping("/import")
    @ResponseStatus(HttpStatus.CREATED)
    public List<JobApplicationResponse> importAll(@Valid @RequestBody ImportRequest req) {
        return service.importAll(user.id(), req);
    }

    @PostMapping("/bulk")
    public List<JobApplicationResponse> bulk(@Valid @RequestBody BulkRequest req) {
        return service.bulk(user.id(), req);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        service.delete(user.id(), id);
    }
}
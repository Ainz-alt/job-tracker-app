package com.vivek.job_tracker;

import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/applications")
public class JobApplicationController {

    private final JobApplicationService service;

    public JobApplicationController(JobApplicationService service) {
        this.service = service;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public JobApplicationResponse create(@Valid @RequestBody JobApplicationRequest req) {
        return service.create(req);
    }

    @GetMapping
    public List<JobApplicationResponse> list() {
        return service.list();
    }

    @GetMapping("/{id}/history")
    public List<StatusHistoryResponse> history(@PathVariable Long id) {
        return service.history(id);
    }

    @GetMapping("/{id}")
    public JobApplicationResponse get(@PathVariable Long id) {
        return service.get(id);
    }

    @PutMapping("/{id}")
    public JobApplicationResponse update(@PathVariable Long id,
            @Valid @RequestBody JobApplicationRequest req) {
        return service.update(id, req);
    }

    @PatchMapping("/{id}/status")
    public JobApplicationResponse updateStatus(@PathVariable Long id,
            @RequestParam ApplicationStatus status) {
        return service.updateStatus(id, status);
    }

    @PatchMapping("/{id}/star")
    public JobApplicationResponse star(@PathVariable Long id, @RequestParam boolean starred) {
        return service.setStarred(id, starred);
    }

    @PostMapping("/import")
    @ResponseStatus(HttpStatus.CREATED)
    public List<JobApplicationResponse> importAll(@Valid @RequestBody ImportRequest req) {
        return service.importAll(req);
    }

    @PostMapping("/bulk")
    public List<JobApplicationResponse> bulk(@Valid @RequestBody BulkRequest req) {
        return service.bulk(req);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        service.delete(id);
    }
}
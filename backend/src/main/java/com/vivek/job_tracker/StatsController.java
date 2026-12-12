package com.vivek.job_tracker;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class StatsController {

    private final StatsService stats;
    private final CurrentUser user;

    public StatsController(StatsService stats, CurrentUser user) {
        this.stats = stats;
        this.user = user;
    }

    @GetMapping("/api/stats")
    public StatsResponse stats() {
        return stats.stats(user.id());
    }
}

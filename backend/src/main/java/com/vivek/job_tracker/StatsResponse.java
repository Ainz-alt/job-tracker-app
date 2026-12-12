package com.vivek.job_tracker;

import java.time.LocalDate;
import java.util.List;

/**
 * Dashboard numbers. "Applied" means the job has an applied date (appliedOn, else
 * the day it first entered APPLIED, else its creation day if it ever left WISHLIST).
 *
 * @param responseRate      responded / applied, 0..1; null when nothing is applied yet
 * @param avgDaysToResponse mean days from applying to the first reply or status change
 *                          past APPLIED; null when no response could be timed
 * @param ghosted           still APPLIED, applied 30+ days ago, no response at all
 * @param funnel            how many jobs ever reached each stage, in stage order
 * @param weekly            applications per week (Monday start), oldest first
 * @param byResume          applied jobs and responses per resume version, most used first
 */
public record StatsResponse(
        int total,
        int wishlist,
        int applied,
        int inProgress,
        int responded,
        Double responseRate,
        Double avgDaysToResponse,
        int interviews,
        int offers,
        int ghosted,
        List<Stage> funnel,
        List<Week> weekly,
        List<ResumeStat> byResume) {

    public record Stage(ApplicationStatus status, int count) {}

    public record Week(LocalDate weekStart, int count) {}

    public record ResumeStat(String version, int applied, int responded) {}
}

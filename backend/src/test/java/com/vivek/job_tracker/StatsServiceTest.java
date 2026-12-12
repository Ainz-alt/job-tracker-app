package com.vivek.job_tracker;

import static com.vivek.job_tracker.ApplicationStatus.*;
import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class StatsServiceTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 12); // a Saturday
    private final List<Statushistory> history = new ArrayList<>();

    private static Instant at(String date) {
        return LocalDate.parse(date).atTime(12, 0).toInstant(ZoneOffset.UTC);
    }

    private JobApplication app(long id, ApplicationStatus status, String appliedOn, String createdAt) {
        JobApplication a = new JobApplication();
        a.setId(id);
        a.setCompany("C" + id);
        a.setRole("R");
        a.setStatus(status);
        if (appliedOn != null) a.setAppliedOn(LocalDate.parse(appliedOn));
        a.setCreatedAt(at(createdAt));
        return a;
    }

    private void change(long appId, ApplicationStatus from, ApplicationStatus to, String date) {
        Statushistory h = new Statushistory();
        h.setApplicationId(appId);
        h.setFromStatus(from);
        h.setToStatus(to);
        h.setChangedAt(at(date));
        history.add(h);
    }

    @Test
    void computesFunnelRatesTimingAndWeeks() {
        List<JobApplication> apps = List.of(
                // 1: wishlist only - not applied
                app(1, WISHLIST, null, "2026-12-01"),
                // 2: applied 1 Dec, interview 6 Dec -> responded after 5 days
                app(2, INTERVIEW, "2026-12-01", "2026-12-01"),
                // 3: applied 20 Oct, nothing since -> ghosted
                app(3, APPLIED, "2026-10-20", "2026-10-20"),
                // 4: applied 10 Dec, email reply 11 Dec -> responded after 1 day
                app(4, APPLIED, "2026-12-10", "2026-12-10"),
                // 5: created straight as REJECTED -> applied (creation day), responded, not timed
                app(5, REJECTED, null, "2026-12-05"),
                // 6: no appliedOn; entered APPLIED 20 Nov, reply 22 Nov beats interview 25 Nov
                app(6, OFFER, null, "2026-11-20"));
        change(1, null, WISHLIST, "2026-12-01");
        change(2, null, APPLIED, "2026-12-01");
        change(2, APPLIED, INTERVIEW, "2026-12-06");
        change(3, null, APPLIED, "2026-10-20");
        change(4, null, APPLIED, "2026-12-10");
        change(5, null, REJECTED, "2026-12-05");
        change(6, null, APPLIED, "2026-11-20");
        change(6, APPLIED, INTERVIEW, "2026-11-25");
        change(6, INTERVIEW, OFFER, "2026-12-02");
        Map<Long, Instant> firstReply = Map.of(4L, at("2026-12-11"), 6L, at("2026-11-22"));

        StatsResponse s = StatsService.compute(apps, history, firstReply, TODAY, ZoneOffset.UTC);

        assertThat(s.total()).isEqualTo(6);
        assertThat(s.wishlist()).isEqualTo(1);
        assertThat(s.applied()).isEqualTo(5);
        assertThat(s.inProgress()).isEqualTo(3);          // 2 interview, 3 and 4 applied
        assertThat(s.responded()).isEqualTo(4);           // 2, 4, 5, 6
        assertThat(s.responseRate()).isEqualTo(0.8);
        assertThat(s.avgDaysToResponse()).isEqualTo(2.7); // (5 + 1 + 2) / 3
        assertThat(s.interviews()).isEqualTo(2);
        assertThat(s.offers()).isEqualTo(1);
        assertThat(s.ghosted()).isEqualTo(1);
        assertThat(s.funnel()).extracting(StatsResponse.Stage::count).containsExactly(5, 0, 2, 1);

        assertThat(s.weekly()).hasSize(12);
        assertThat(s.weekly().getFirst().weekStart()).isEqualTo(LocalDate.of(2026, 9, 21));
        assertThat(s.weekly().getLast().weekStart()).isEqualTo(LocalDate.of(2026, 12, 7));
        assertThat(s.weekly()).extracting(StatsResponse.Week::count)
                .containsExactly(0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 2, 1);
    }

    @Test
    void ghostedJobsAreNotResponses() {
        List<JobApplication> apps = List.of(
                // 1: marked ghosted 1 Dec -> counted as no reply, not as a rejection
                app(1, REJECTED, "2026-10-01", "2026-10-01"),
                // 2: interviewed, then marked ghosted -> still responded
                app(2, REJECTED, "2026-11-01", "2026-11-01"),
                // 3: really rejected
                app(3, REJECTED, "2026-11-10", "2026-11-10"));
        change(1, null, APPLIED, "2026-10-01");
        change(1, APPLIED, REJECTED, "2026-12-01");
        history.getLast().setSource(JobApplicationService.GHOSTED_SOURCE);
        change(2, null, APPLIED, "2026-11-01");
        change(2, APPLIED, INTERVIEW, "2026-11-05");
        change(2, INTERVIEW, REJECTED, "2026-12-01");
        history.getLast().setSource(JobApplicationService.GHOSTED_SOURCE);
        change(3, null, APPLIED, "2026-11-10");
        change(3, APPLIED, REJECTED, "2026-11-12");

        StatsResponse s = StatsService.compute(apps, history, Map.of(), TODAY, ZoneOffset.UTC);

        assertThat(s.responded()).isEqualTo(2);
        assertThat(s.ghosted()).isEqualTo(1);
        assertThat(s.avgDaysToResponse()).isEqualTo(3.0); // (4 + 2) / 2: ghosted moves are not timed
    }

    @Test
    void groupsResponsesByResumeVersion() {
        List<JobApplication> apps = new ArrayList<>(List.of(
                app(1, INTERVIEW, "2026-12-01", "2026-12-01"),
                app(2, APPLIED, "2026-12-01", "2026-12-01"),
                app(3, APPLIED, "2026-12-02", "2026-12-02"),
                app(4, ASSESSMENT, "2026-12-03", "2026-12-03"),
                app(5, WISHLIST, null, "2026-12-03")));       // not applied: left out
        apps.get(0).setResumeVersion("Backend v3");
        apps.get(1).setResumeVersion(" Backend v3 ");
        apps.get(2).setResumeVersion("Fullstack");
        apps.get(4).setResumeVersion("Fullstack");
        // 4 has no version: left out

        StatsResponse s = StatsService.compute(apps, history, Map.of(), TODAY, ZoneOffset.UTC);

        assertThat(s.byResume()).containsExactly(
                new StatsResponse.ResumeStat("Backend v3", 2, 1),
                new StatsResponse.ResumeStat("Fullstack", 1, 0));
    }

    @Test
    void emptyDataHasNoRates() {
        StatsResponse s = StatsService.compute(List.of(), List.of(), Map.of(), TODAY, ZoneOffset.UTC);
        assertThat(s.responseRate()).isNull();
        assertThat(s.avgDaysToResponse()).isNull();
        assertThat(s.weekly()).extracting(StatsResponse.Week::count).containsOnly(0);
    }
}

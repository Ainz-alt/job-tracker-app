package com.vivek.job_tracker;

import static com.vivek.job_tracker.ApplicationStatus.*;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StatsService {

    static final int WEEKS = 12;
    static final int GHOSTED_AFTER_DAYS = 30;
    private static final Set<ApplicationStatus> RESPONSE = EnumSet.of(ASSESSMENT, INTERVIEW, OFFER, REJECTED);
    private static final Set<ApplicationStatus> IN_PROGRESS = EnumSet.of(APPLIED, ASSESSMENT, INTERVIEW);

    private final JobApplicationRepository applications;
    private final StatusHistoryRepository history;
    private final EmailReplyRepository replies;

    public StatsService(JobApplicationRepository applications, StatusHistoryRepository history,
                        EmailReplyRepository replies) {
        this.applications = applications;
        this.history = history;
        this.replies = replies;
    }

    @Transactional(readOnly = true)
    public StatsResponse stats(Long userId) {
        Map<Long, Instant> firstReply = replies.firstReplyByApplication(userId).stream()
                .collect(Collectors.toMap(EmailReplyRepository.FirstReply::getApplicationId,
                        EmailReplyRepository.FirstReply::getFirstAt));
        return compute(applications.findByUserId(userId), history.findByUserId(userId), firstReply,
                LocalDate.now(), ZoneId.systemDefault());
    }

    /** Pure calculation, so it can be tested without a database. */
    static StatsResponse compute(List<JobApplication> apps, List<Statushistory> allHistory,
                                 Map<Long, Instant> firstReply, LocalDate today, ZoneId zone) {
        Map<Long, List<Statushistory>> historyByApp = allHistory.stream()
                .sorted(Comparator.comparing(Statushistory::getChangedAt))
                .collect(Collectors.groupingBy(Statushistory::getApplicationId));

        int wishlist = 0, applied = 0, inProgress = 0, responded = 0, ghosted = 0;
        int assessment = 0, interviews = 0, offers = 0;
        long timedDays = 0;
        int timedCount = 0;
        LocalDate firstWeek = monday(today).minusWeeks(WEEKS - 1);
        int[] weekly = new int[WEEKS];
        Map<String, int[]> resumes = new HashMap<>(); // version -> {applied, responded}

        for (JobApplication a : apps) {
            List<Statushistory> h = historyByApp.getOrDefault(a.getId(), List.of());
            Set<ApplicationStatus> reached = EnumSet.of(a.getStatus());
            h.forEach(e -> reached.add(e.getToStatus()));

            if (a.getStatus() == WISHLIST) wishlist++;
            if (IN_PROGRESS.contains(a.getStatus())) inProgress++;
            if (reached.contains(ASSESSMENT)) assessment++;
            if (reached.contains(INTERVIEW)) interviews++;
            if (reached.contains(OFFER)) offers++;

            Optional<LocalDate> appliedOn = appliedDate(a, h, zone);
            if (appliedOn.isEmpty()) continue;
            applied++;

            long week = ChronoUnit.WEEKS.between(firstWeek, monday(appliedOn.get()));
            if (week >= 0 && week < WEEKS) weekly[(int) week]++;

            // Marked ghosted = moved to Rejected because nobody answered: not a response.
            boolean ghostedOut = a.getStatus() == REJECTED && !h.isEmpty()
                    && isGhosted(h.get(h.size() - 1));
            boolean hasResponse = h.stream().anyMatch(e -> !isGhosted(e) && RESPONSE.contains(e.getToStatus()))
                    || (!ghostedOut && RESPONSE.contains(a.getStatus()))
                    || firstReply.containsKey(a.getId());
            if (hasResponse) responded++;

            String resume = a.getResumeVersion() == null ? "" : a.getResumeVersion().trim();
            if (!resume.isEmpty()) {
                int[] r = resumes.computeIfAbsent(resume, k -> new int[2]);
                r[0]++;
                if (hasResponse) r[1]++;
            }

            Optional<Instant> responseAt = firstResponse(h, firstReply.get(a.getId()));
            if (responseAt.isPresent()) {
                LocalDate respondedOn = LocalDate.ofInstant(responseAt.get(), zone);
                timedDays += Math.max(0, ChronoUnit.DAYS.between(appliedOn.get(), respondedOn));
                timedCount++;
            }

            if (!hasResponse && (ghostedOut || (a.getStatus() == APPLIED
                    && ChronoUnit.DAYS.between(appliedOn.get(), today) >= GHOSTED_AFTER_DAYS))) {
                ghosted++;
            }
        }

        List<StatsResponse.Week> weeks = new ArrayList<>();
        for (int i = 0; i < WEEKS; i++) weeks.add(new StatsResponse.Week(firstWeek.plusWeeks(i), weekly[i]));

        return new StatsResponse(
                apps.size(), wishlist, applied, inProgress, responded,
                applied == 0 ? null : (double) responded / applied,
                timedCount == 0 ? null : Math.round(10.0 * timedDays / timedCount) / 10.0,
                interviews, offers, ghosted,
                List.of(new StatsResponse.Stage(APPLIED, applied),
                        new StatsResponse.Stage(ASSESSMENT, assessment),
                        new StatsResponse.Stage(INTERVIEW, interviews),
                        new StatsResponse.Stage(OFFER, offers)),
                weeks,
                resumes.entrySet().stream()
                        .map(e -> new StatsResponse.ResumeStat(e.getKey(), e.getValue()[0], e.getValue()[1]))
                        .sorted(Comparator.comparingInt(StatsResponse.ResumeStat::applied).reversed()
                                .thenComparing(StatsResponse.ResumeStat::version))
                        .toList());
    }

    /** appliedOn, else the day it first entered APPLIED, else creation day if it left WISHLIST. */
    static Optional<LocalDate> appliedDate(JobApplication a, List<Statushistory> h, ZoneId zone) {
        if (a.getAppliedOn() != null) return Optional.of(a.getAppliedOn());
        Optional<LocalDate> firstApplied = h.stream()
                .filter(e -> e.getToStatus() == APPLIED)
                .findFirst()
                .map(e -> LocalDate.ofInstant(e.getChangedAt(), zone));
        if (firstApplied.isPresent()) return firstApplied;
        if (a.getStatus() != WISHLIST && a.getCreatedAt() != null) {
            return Optional.of(LocalDate.ofInstant(a.getCreatedAt(), zone));
        }
        return Optional.empty();
    }

    /**
     * Earliest real response: an email reply, or a status change into a response
     * status. "Added as INTERVIEW" (no from-status) is not timed: we don't know
     * when that response actually came.
     */
    static Optional<Instant> firstResponse(List<Statushistory> h, Instant firstReplyAt) {
        Optional<Instant> change = h.stream()
                .filter(e -> e.getFromStatus() != null && !isGhosted(e) && RESPONSE.contains(e.getToStatus()))
                .map(Statushistory::getChangedAt)
                .findFirst();
        if (firstReplyAt == null) return change;
        return change.map(c -> c.isBefore(firstReplyAt) ? c : firstReplyAt).or(() -> Optional.of(firstReplyAt));
    }

    private static boolean isGhosted(Statushistory e) {
        return JobApplicationService.GHOSTED_SOURCE.equals(e.getSource());
    }

    private static LocalDate monday(LocalDate d) {
        return d.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }
}

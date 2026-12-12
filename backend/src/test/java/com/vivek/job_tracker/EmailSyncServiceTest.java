package com.vivek.job_tracker;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;

class EmailSyncServiceTest {

    @Test
    void queryMatchesCompanyInSenderOrSubjectSinceDayBeforeApplying() {
        JobApplication a = new JobApplication();
        a.setCompany("  Acme \"Labs\" ");
        a.setAppliedOn(LocalDate.of(2026, 12, 1));

        long expectedAfter = LocalDate.of(2026, 11, 30)
                .atStartOfDay(ZoneId.systemDefault()).toEpochSecond();

        assertThat(EmailSyncService.query(a))
                .startsWith("{from:\"Acme Labs\" subject:\"Acme Labs\"}")
                .contains("after:" + expectedAfter)
                .contains("-from:me")
                .contains("-category:promotions");
    }

    @Test
    void queryAlsoMatchesTheContactsAddressStrippedOfQuerySyntax() {
        JobApplication a = new JobApplication();
        a.setCompany("Acme");
        a.setAppliedOn(LocalDate.of(2026, 12, 1));
        a.setContactEmail("priya@talent-agency.io} OR {x");

        assertThat(EmailSyncService.query(a))
                .startsWith("{from:\"Acme\" subject:\"Acme\" from:priya@talent-agency.ioORx}");

        a.setContactEmail(null);
        assertThat(EmailSyncService.query(a)).startsWith("{from:\"Acme\" subject:\"Acme\"}");
    }
}

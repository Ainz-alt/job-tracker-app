package com.vivek.job_tracker;

import static org.assertj.core.api.Assertions.assertThat;

import com.vivek.job_tracker.ApplicationEmailParser.Parsed;
import java.util.Optional;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class ApplicationEmailParserTest {

    @ParameterizedTest(name = "{1}")
    @CsvSource(delimiter = '|', nullValues = "-", textBlock = """
        # from                                            | subject                                                      | snippet                                              | company       | role                 | site
        LinkedIn <jobs-noreply@linkedin.com>              | Vivek, your application was sent to Acme Corp               | Your application was sent to Acme Corp               | Acme Corp     | -                    | LinkedIn
        Indeed Apply <indeedapply@indeed.com>             | Indeed Application: Backend Developer                        | Your application has been submitted.                 | -             | Backend Developer    | Indeed
        Acme Careers <no-reply@greenhouse.io>             | Thank you for applying to Acme!                              | Hi Vivek, thanks for your interest                   | Acme          | -                    | Greenhouse
        Globex Talent Acquisition <careers@globex.com>    | Thanks for applying for the Data Analyst position at Globex  | We will review your application                      | Globex        | Data Analyst         | Email
        Initech Recruiting <jobs@initech.com>             | We received your application for Software Engineer II       | Our team will be in touch.                           | Initech       | Software Engineer II | Email
        Naukri <info@naukri.com>                          | Application submitted for Java Developer at Hooli            | -                                                    | Hooli         | Java Developer       | Naukri
        Umbrella HR <hr@umbrella.co.in>                   | Umbrella Corp - Application received                         | -                                                  | Umbrella Corp | -                    | Email
        no-reply@stark.com                                | Thank you for your application                               | Thank you for your application to Stark Industries. We will be in touch | Stark Industries | - | Email
        """)
    void extractsCompanyAndRole(String from, String subject, String snippet,
                                String company, String role, String site) {
        Optional<Parsed> parsed = ApplicationEmailParser.parse(from, subject, snippet);
        assertThat(parsed).isPresent();
        assertThat(parsed.get().company()).isEqualTo(company);
        assertThat(parsed.get().role()).isEqualTo(role);
        assertThat(parsed.get().site()).isEqualTo(site);
    }

    @ParameterizedTest(name = "{0}")
    @CsvSource(delimiter = '|', nullValues = "-", textBlock = """
        # subject                                        | snippet
        Thank you for applying to Acme                   | Unfortunately, we have decided to move forward with other candidates
        Your application to Acme                         | We regret to inform you
        Your application was viewed by Acme              | -
        Interview invitation - Acme                      | Thank you for applying, we'd like to schedule
        Jobs you may be interested in                    | 25 new jobs. Apply now
        Weekly newsletter                                | Lots of news
        """)
    void ignoresNonConfirmations(String subject, String snippet) {
        assertThat(ApplicationEmailParser.parse("Acme <hr@acme.com>", subject, snippet)).isEmpty();
    }
}

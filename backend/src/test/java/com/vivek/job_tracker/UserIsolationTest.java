package com.vivek.job_tracker;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oidcLogin;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.OidcLoginRequestPostProcessor;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/**
 * One account must never see or change another's data. Runs in a transaction
 * that is rolled back, so nothing is left in the database.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class UserIsolationTest {

    @Autowired MockMvc mvc;
    @Autowired AppUserService users;
    @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;
    @Autowired jakarta.persistence.EntityManager em;

    private final OidcLoginRequestPostProcessor alice = oidcLogin().idToken(t -> t.subject("test-alice"));
    private final OidcLoginRequestPostProcessor bob = oidcLogin().idToken(t -> t.subject("test-bob"));

    @BeforeEach
    void accounts() {
        users.upsert("test-alice", "alice@example.com", "Alice", null);
        users.upsert("test-bob", "bob@example.com", "Bob", null);
    }

    private long createJob(OidcLoginRequestPostProcessor who, String company) throws Exception {
        String body = mvc.perform(post("/api/applications").with(who).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"company\":\"" + company + "\",\"role\":\"Dev\",\"status\":\"APPLIED\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(body, "$.id")).longValue();
    }

    @Test
    void anotherUsersJobIsInvisibleAndUntouchable() throws Exception {
        long job = createJob(alice, "Acme");

        mvc.perform(get("/api/applications").with(alice))
                .andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/applications").with(bob))
                .andExpect(jsonPath("$.length()").value(0));

        // Bob gets a 404, exactly as for a job that doesn't exist.
        mvc.perform(get("/api/applications/" + job).with(bob)).andExpect(status().isNotFound());
        mvc.perform(get("/api/applications/" + job + "/history").with(bob)).andExpect(status().isNotFound());
        mvc.perform(get("/api/applications/" + job + "/replies").with(bob)).andExpect(status().isNotFound());
        mvc.perform(put("/api/applications/" + job).with(bob).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"company\":\"Hacked\",\"role\":\"Dev\"}"))
                .andExpect(status().isNotFound());
        mvc.perform(patch("/api/applications/" + job + "/status?status=OFFER").with(bob).with(csrf()))
                .andExpect(status().isNotFound());
        mvc.perform(patch("/api/applications/" + job + "/star?starred=true").with(bob).with(csrf()))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/applications/bulk").with(bob).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ids\":[" + job + "],\"action\":\"DELETE\"}"))
                .andExpect(status().isNotFound());
        mvc.perform(delete("/api/applications/" + job).with(bob).with(csrf())).andExpect(status().isNotFound());

        mvc.perform(get("/api/stats").with(bob)).andExpect(jsonPath("$.total").value(0));
        mvc.perform(get("/api/stats").with(alice)).andExpect(jsonPath("$.total").value(1));

        // Still Alice's and unchanged.
        mvc.perform(get("/api/applications/" + job).with(alice))
                .andExpect(jsonPath("$.company").value("Acme"))
                .andExpect(jsonPath("$.status").value("APPLIED"))
                .andExpect(jsonPath("$.starred").value(false));
    }

    @Test
    void apiNeedsSignInAndCsrf() throws Exception {
        mvc.perform(get("/api/applications")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/me")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/applications").with(alice)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"company\":\"Acme\",\"role\":\"Dev\"}"))
                .andExpect(status().isForbidden()); // no CSRF token
    }

    @Test
    void meShowsTheAccountAndDeleteRemovesEverything() throws Exception {
        long job = createJob(alice, "Acme");
        createJob(bob, "Globex");

        mvc.perform(get("/api/me").with(alice))
                .andExpect(jsonPath("$.email").value("alice@example.com"))
                .andExpect(jsonPath("$.name").value("Alice"));

        mvc.perform(delete("/api/me").with(alice).with(csrf())).andExpect(status().isNoContent());

        em.flush(); // in the app the request's transaction commits here
        org.assertj.core.api.Assertions.assertThat(jdbc.queryForObject(
                "select count(*) from job_application where id = ?", Integer.class, job)).isZero();
        mvc.perform(get("/api/applications").with(bob))
                .andExpect(jsonPath("$.length()").value(1));
    }
}

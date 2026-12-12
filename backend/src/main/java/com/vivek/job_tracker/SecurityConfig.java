package com.vivek.job_tracker;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.logout.HttpStatusReturningLogoutSuccessHandler;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;

/**
 * Sign in with Google (session cookie); every /api call needs a signed-in user.
 * The frontend is served from the same origin, so no CORS. CSRF uses the
 * XSRF-TOKEN cookie that Angular's HttpClient sends back as a header.
 */
@Configuration
public class SecurityConfig {

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, AppUserService users,
                                            @Value("${app.base-url}") String baseUrl) throws Exception {
        var api = PathPatternRequestMatcher.withDefaults().matcher("/api/**");
        http
                .authorizeHttpRequests(a -> a
                        .requestMatchers(api).authenticated()
                        .anyRequest().permitAll())
                .oauth2Login(o -> o
                        .userInfoEndpoint(u -> u.oidcUserService(users))
                        .defaultSuccessUrl(baseUrl + "/", true)
                        .failureHandler((request, response, e) -> {
                            String code = e instanceof OAuth2AuthenticationException oe
                                    ? oe.getError().getErrorCode() : "failed";
                            response.sendRedirect(baseUrl + "/?login=" + code.replaceAll("[^a-z_]", ""));
                        }))
                .logout(l -> l
                        .logoutRequestMatcher(PathPatternRequestMatcher.withDefaults()
                                .matcher(org.springframework.http.HttpMethod.POST, "/api/logout"))
                        .logoutSuccessHandler(new HttpStatusReturningLogoutSuccessHandler(HttpStatus.NO_CONTENT)))
                // API calls get a plain 401 instead of a redirect to Google.
                .exceptionHandling(e -> e.defaultAuthenticationEntryPointFor(
                        new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED), api))
                .csrf(c -> c.spa());
        return http.build();
    }
}

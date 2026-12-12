package com.vivek.job_tracker;

import java.util.Collection;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.OidcUserInfo;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;

/** The signed-in Google user, carrying our own user id so requests don't look it up again. */
public class AppOidcUser extends DefaultOidcUser {

    private final Long userId;

    public AppOidcUser(Long userId, Collection<? extends GrantedAuthority> authorities,
                       OidcIdToken idToken, OidcUserInfo userInfo) {
        super(authorities, idToken, userInfo);
        this.userId = userId;
    }

    public Long getUserId() {
        return userId;
    }
}

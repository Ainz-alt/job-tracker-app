package com.vivek.job_tracker;

import static java.util.regex.Pattern.CASE_INSENSITIVE;

import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Rule-based reading of "you applied" confirmation emails. No network, no AI:
 * it pulls company and role out of common subject/snippet wordings, and leaves
 * a field null when no rule fits (the user fills it in before adding).
 */
final class ApplicationEmailParser {

    record Parsed(String company, String role, String site) {}

    /** Gmail search terms for confirmation emails (OR'ed together). */
    static final List<String> SEARCH_PHRASES = List.of(
            "thank you for applying", "thanks for applying", "thank you for your application",
            "application was sent", "received your application", "application has been received",
            "application received", "application submitted", "application has been submitted",
            "successfully applied", "Indeed Application");

    private static final Pattern CONFIRMATION = Pattern.compile(
            "thank(?:s| you) for (?:applying|your application)"
                    + "|application (?:was|has been) (?:sent|submitted|received)"
                    + "|received your application|application (?:submitted|received)"
                    + "|successfully applied|indeed application:",
            CASE_INSENSITIVE);

    /** Subjects that use similar words but are not confirmations. */
    private static final Pattern NOT_CONFIRMATION_SUBJECT = Pattern.compile(
            "viewed|interview|assessment|offer|update on|status of|next round"
                    + "|jobs? (?:for you|you may|alert)|recommended|apply now|is hiring|new jobs",
            CASE_INSENSITIVE);

    /** Rejections often open with "thank you for applying". */
    private static final Pattern REJECTION = Pattern.compile(
            "unfortunately|regret to|not to (?:move|proceed) forward|not be moving forward"
                    + "|decided to (?:move|proceed|pursue) (?:forward )?with other|not been selected",
            CASE_INSENSITIVE);

    private static final String ROLE_SUFFIX = "(?:\\s+(?:position|role|job|opening|vacancy))?";
    /** "application", "applying", "application submitted/received/sent" before "for". */
    private static final String APPLIED = "(?:applying|application(?:\\s+(?:submitted|received|sent))?)";

    /** Tried in order on the subject, then on the snippet. */
    private static final List<Pattern> RULES = List.of(
            // "Thanks for applying for the Backend Engineer position at Acme"
            Pattern.compile(APPLIED + "\\s+for\\s+(?:the\\s+)?(?<role>.+?)" + ROLE_SUFFIX
                    + "\\s+(?:at|with)\\s+(?<company>.+)", CASE_INSENSITIVE),
            // LinkedIn: "Vivek, your application was sent to Acme"
            Pattern.compile("application was sent to\\s+(?<company>.+)", CASE_INSENSITIVE),
            // Indeed: "Indeed Application: Backend Engineer"
            Pattern.compile("indeed application:\\s*(?<role>.+)", CASE_INSENSITIVE),
            // "Thank you for applying to Acme", "your application to Acme"
            Pattern.compile("(?:applying|application)\\s+(?:to|with)\\s+(?<company>.+)", CASE_INSENSITIVE),
            // "We received your application for Data Analyst"
            Pattern.compile(APPLIED + "\\s+for\\s+(?:the\\s+)?(?<role>.+?)" + ROLE_SUFFIX
                    + "\\s*$", CASE_INSENSITIVE),
            // "Acme | Application received", "Acme - Application submitted"
            Pattern.compile("^(?<company>[^|:\\-–]+?)\\s*[|:\\-–]\\s*(?:your\\s+)?application\\s+(?:received|submitted)",
                    CASE_INSENSITIVE));

    /** Senders whose display name is a job site or ATS, not the employer. */
    private static final List<String> NOT_EMPLOYER = List.of(
            "linkedin", "indeed", "naukri", "glassdoor", "wellfound", "angel", "instahyre",
            "foundit", "monster", "hirist", "cutshort", "internshala", "greenhouse", "lever",
            "workday", "myworkday", "ashby", "smartrecruiters", "icims", "taleo",
            "successfactors", "jobvite", "bamboohr", "zohorecruit", "darwinbox", "keka");

    private static final Pattern SENDER_NOISE = Pattern.compile(
            "\\b(?:careers?|recruiting|recruitment|talent(?:\\s+acquisition)?|hiring(?:\\s+team)?"
                    + "|jobs|team|hr|people|no-?reply|notifications?)\\b|\\bvia\\s+\\S+",
            CASE_INSENSITIVE);

    private ApplicationEmailParser() {}

    /** True for a "you applied" confirmation, false for rejections and other mail. */
    static boolean isConfirmation(String subject, String snippet) {
        String s = nz(subject);
        if (NOT_CONFIRMATION_SUBJECT.matcher(s).find()) return false;
        if (REJECTION.matcher(s + " " + nz(snippet)).find()) return false;
        return CONFIRMATION.matcher(s + " " + nz(snippet)).find();
    }

    /** Empty when the email is not a confirmation; fields may be null when no rule fits. */
    static Optional<Parsed> parse(String from, String subject, String snippet) {
        if (!isConfirmation(subject, snippet)) return Optional.empty();

        String company = null;
        String role = null;
        for (String text : List.of(nz(subject), firstSentence(nz(snippet)))) {
            for (Pattern rule : RULES) {
                Matcher m = rule.matcher(text);
                if (!m.find()) continue;
                if (company == null && hasGroup(rule, "company")) company = clean(m.group("company"));
                if (role == null && hasGroup(rule, "role")) role = clean(m.group("role"));
            }
            if (company != null && role != null) break;
        }
        if (company == null) company = companyFromSender(from);
        return Optional.of(new Parsed(company, role, site(from)));
    }

    static String site(String from) {
        String domain = domain(from);
        if (domain.contains("linkedin")) return "LinkedIn";
        if (domain.contains("indeed")) return "Indeed";
        if (domain.contains("naukri")) return "Naukri";
        if (domain.contains("glassdoor")) return "Glassdoor";
        if (domain.contains("wellfound") || domain.contains("angel.co")) return "Wellfound";
        if (domain.contains("instahyre")) return "Instahyre";
        if (domain.contains("greenhouse")) return "Greenhouse";
        if (domain.contains("lever.co")) return "Lever";
        if (domain.contains("workday")) return "Workday";
        if (domain.contains("ashby")) return "Ashby";
        return "Email";
    }

    /** "Acme Careers <jobs@acme.com>" -> "Acme"; null for job sites and ATS senders. */
    static String companyFromSender(String from) {
        String f = nz(from);
        String lower = f.toLowerCase(Locale.ROOT);
        if (NOT_EMPLOYER.stream().anyMatch(lower::contains)) return null;
        int lt = f.indexOf('<');
        String name = (lt > 0 ? f.substring(0, lt) : "").replace("\"", "").trim();
        String cleaned = clean(SENDER_NOISE.matcher(name).replaceAll(" "));
        if (cleaned != null) return cleaned;
        String domain = domain(f);
        if (domain.isEmpty()) return null;
        String[] parts = domain.split("\\.");
        String label = parts.length >= 2 ? parts[parts.length - 2] : parts[0];
        return label.isEmpty() ? null : Character.toUpperCase(label.charAt(0)) + label.substring(1);
    }

    /** Trim junk around an extracted name; null if nothing sensible is left. */
    static String clean(String s) {
        if (s == null) return null;
        String t = s.replaceAll("\\s+", " ").trim();
        t = t.replaceAll("(?i)\\s+via\\s+\\S+$", "");
        t = t.replaceAll("^[\"'“‘]+|[\"'”’]+$", "");
        t = t.replaceAll("[\\s.,!?:;|\\-–]+$", "").trim();
        if (t.isEmpty() || t.length() > 100) return null;
        return t;
    }

    private static String firstSentence(String s) {
        Matcher m = Pattern.compile("[!?\\n]|\\.\\s").matcher(s);
        return m.find() ? s.substring(0, m.start()) : s;
    }

    private static String domain(String from) {
        String f = nz(from).toLowerCase(Locale.ROOT);
        int at = f.lastIndexOf('@');
        if (at < 0) return "";
        return f.substring(at + 1).replaceAll("[>\\s].*$", "");
    }

    private static boolean hasGroup(Pattern p, String name) {
        return p.pattern().contains("?<" + name + ">");
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }
}

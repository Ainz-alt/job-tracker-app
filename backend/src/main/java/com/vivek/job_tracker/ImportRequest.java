package com.vivek.job_tracker;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Jobs from a CSV file, already parsed and checked by the frontend. Saved all or nothing. */
public record ImportRequest(@NotEmpty @Size(max = 2000) List<@Valid @NotNull Item> items) {

    public record Item(@Valid @NotNull JobApplicationRequest job, boolean starred) {}
}

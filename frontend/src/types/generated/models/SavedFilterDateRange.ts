/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
export type SavedFilterDateRange = {
    /**
     * Start bound as ISO8601 or a rolling expression such as -7d
     */
    start: string;
    /**
     * End bound as ISO8601 or a rolling expression such as -3d or now
     */
    end: string;
    preset?: (string | null);
};


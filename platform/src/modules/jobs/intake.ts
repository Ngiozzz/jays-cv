// Bulk post, Job sources (the job scraper) and Jobs found are switched OFF for now (user, 2026-12-02):
// jobs are posted one at a time with Post a job, which still reads Jay's posters with the AI.
// Their code and everything they found stay as they are. Set this to true to bring them back.
export const BULK_INTAKE_ON = false;

// The admin pages that switch off with it
export const BULK_INTAKE_PATHS = ["/admin/inbox", "/admin/job-sources"];

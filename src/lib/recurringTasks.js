// Weekly recurring tasks, auto-created every Monday by /api/cron/create-weekly-tasks.
// Add or remove entries here as retainer clients change — no other code needs to change.
// Entry shape: { client, taskTitle, taskDescription, links: [], assignedTo }
//
// Also see RECURRING_MONTHLY_TASKS below, created on the 1st of each month
// by /api/cron/create-monthly-tasks.
//
// Currently empty: no recurring tasks are auto-created.

export const RECURRING_WEEKLY_TASKS = [];

// Monthly recurring tasks, auto-created on the 1st of each month by
// /api/cron/create-monthly-tasks.
export const RECURRING_MONTHLY_TASKS = [];

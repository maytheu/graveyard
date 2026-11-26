CREATE TABLE `artifacts` (
	`job_id` text NOT NULL,
	`kind` text NOT NULL,
	`path` text NOT NULL,
	PRIMARY KEY(`job_id`, `kind`)
);
--> statement-breakpoint
CREATE TABLE `autopsies` (
	`job_id` text PRIMARY KEY NOT NULL,
	`json` text NOT NULL,
	`api_hash` text NOT NULL,
	`api_json` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `events` (
	`job_id` text NOT NULL,
	`seq` integer NOT NULL,
	`type` text NOT NULL,
	`payload` text NOT NULL,
	PRIMARY KEY(`job_id`, `seq`)
);
--> statement-breakpoint
CREATE TABLE `jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`pkg` text NOT NULL,
	`version` text NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`stage` text DEFAULT 'queued' NOT NULL,
	`verdict` text,
	`rot_before` integer,
	`rot_after` integer,
	`error` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	`claimed_at` integer
);
--> statement-breakpoint
CREATE TABLE `plans` (
	`job_id` text PRIMARY KEY NOT NULL,
	`json` text NOT NULL,
	`allow_high_risk` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`job_id` text NOT NULL,
	`step_id` text NOT NULL,
	`attempt` integer NOT NULL,
	`command` text NOT NULL,
	`exit_code` integer NOT NULL,
	`log_path` text NOT NULL,
	`ok` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `snapshots` (
	`job_id` text PRIMARY KEY NOT NULL,
	`registry_json` text NOT NULL,
	`unpacked_bytes` integer NOT NULL,
	`license` text NOT NULL
);

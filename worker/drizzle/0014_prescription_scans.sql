CREATE TABLE `prescription_scans` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_pid` text NOT NULL,
	`r2_key` text NOT NULL,
	`status` text DEFAULT 'uploaded' NOT NULL,
	`extraction` text,
	`extraction_warnings` text DEFAULT '[]' NOT NULL,
	`uploaded_by` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`patient_pid`) REFERENCES `patients`(`pid`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`uploaded_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `prescription_scans_patient_idx` ON `prescription_scans` (`patient_pid`);

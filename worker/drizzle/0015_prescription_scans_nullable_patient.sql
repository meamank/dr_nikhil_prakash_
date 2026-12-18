CREATE TABLE `__new_prescription_scans` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_pid` text,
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
INSERT INTO `__new_prescription_scans` (
	`id`,
	`patient_pid`,
	`r2_key`,
	`status`,
	`extraction`,
	`extraction_warnings`,
	`uploaded_by`,
	`created_at`,
	`updated_at`
)
SELECT
	`id`,
	`patient_pid`,
	`r2_key`,
	`status`,
	`extraction`,
	`extraction_warnings`,
	`uploaded_by`,
	`created_at`,
	`updated_at`
FROM `prescription_scans`;
--> statement-breakpoint
DROP TABLE `prescription_scans`;
--> statement-breakpoint
ALTER TABLE `__new_prescription_scans` RENAME TO `prescription_scans`;
--> statement-breakpoint
CREATE INDEX `prescription_scans_patient_idx` ON `prescription_scans` (`patient_pid`);

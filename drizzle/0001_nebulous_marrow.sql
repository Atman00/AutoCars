CREATE TABLE `showroom` (
	`id` integer PRIMARY KEY NOT NULL,
	`data` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `cars` ADD `images` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `enquiries` ADD `intent` text DEFAULT 'purchase' NOT NULL;--> statement-breakpoint
ALTER TABLE `enquiries` ADD `preferred_at` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `enquiries` ADD `visit_at` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `enquiries` ADD `public_message` text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `idx_enquiries_visit_slot` ON `enquiries` (`visit_at`) WHERE "enquiries"."status" = 'visit' AND "enquiries"."visit_at" <> '';
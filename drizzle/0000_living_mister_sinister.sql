CREATE TABLE `cars` (
	`id` text PRIMARY KEY NOT NULL,
	`brand` text NOT NULL,
	`name` text NOT NULL,
	`variant` text NOT NULL,
	`year` integer NOT NULL,
	`km` integer NOT NULL,
	`transmission` text NOT NULL,
	`fuel` text NOT NULL,
	`engine` text NOT NULL,
	`seats` integer NOT NULL,
	`type` text NOT NULL,
	`color` text NOT NULL,
	`price` integer NOT NULL,
	`image` text NOT NULL,
	`tag` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_cars_status` ON `cars` (`status`);--> statement-breakpoint
CREATE TABLE `enquiries` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`car_id` text NOT NULL,
	`car_name` text NOT NULL,
	`car_year` integer NOT NULL,
	`price` integer NOT NULL,
	`customer_name` text NOT NULL,
	`phone` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`admin_note` text DEFAULT '' NOT NULL,
	`request_key` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`car_id`) REFERENCES `cars`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_enquiries_user_created` ON `enquiries` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_enquiries_created` ON `enquiries` (`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `idx_enquiries_user_key` ON `enquiries` (`user_id`,`request_key`);
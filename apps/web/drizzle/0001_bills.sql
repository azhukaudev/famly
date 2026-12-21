CREATE TABLE `bill` (
	`id` text PRIMARY KEY NOT NULL,
	`family_id` text NOT NULL,
	`name` text NOT NULL,
	`category_id` text,
	`amount` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`family_id`) REFERENCES `family`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`category_id`) REFERENCES `category`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "bill_amount_positive" CHECK("bill"."amount" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bill_family_id_name_idx` ON `bill` (`family_id`,`name`);--> statement-breakpoint
CREATE INDEX `bill_category_id_idx` ON `bill` (`category_id`);--> statement-breakpoint
CREATE TABLE `period_bill` (
	`period_id` text NOT NULL,
	`bill_id` text NOT NULL,
	`amount` integer,
	PRIMARY KEY(`period_id`, `bill_id`),
	FOREIGN KEY (`period_id`) REFERENCES `period`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`bill_id`) REFERENCES `bill`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "period_bill_amount_positive" CHECK("period_bill"."amount" is null or "period_bill"."amount" > 0)
);
--> statement-breakpoint
CREATE INDEX `period_bill_bill_id_idx` ON `period_bill` (`bill_id`);--> statement-breakpoint
ALTER TABLE `spend` ADD `bill_id` text REFERENCES `bill`(`id`) ON UPDATE no action ON DELETE set null;--> statement-breakpoint
CREATE INDEX `spend_bill_id_date_idx` ON `spend` (`bill_id`,`date`);
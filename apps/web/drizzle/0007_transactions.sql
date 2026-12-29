CREATE TABLE `transaction` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`kind` text NOT NULL,
	`category_id` text,
	`amount` integer NOT NULL,
	`date` text NOT NULL,
	`note` text,
	`created_by_id` text,
	`bill_id` text,
	`paid_deleted_bill` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `household`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`category_id`) REFERENCES `category`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`created_by_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`bill_id`) REFERENCES `bill`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "transaction_amount_positive" CHECK("transaction"."amount" > 0),
	CONSTRAINT "transaction_kind" CHECK("transaction"."kind" in ('spend', 'income')),
	CONSTRAINT "transaction_income_is_plain" CHECK("transaction"."kind" = 'spend' or ("transaction"."category_id" is null and "transaction"."bill_id" is null and not "transaction"."paid_deleted_bill"))
);
--> statement-breakpoint
CREATE INDEX `transaction_household_id_date_idx` ON `transaction` (`household_id`,`date`);--> statement-breakpoint
CREATE INDEX `transaction_household_id_kind_date_idx` ON `transaction` (`household_id`,`kind`,`date`);--> statement-breakpoint
CREATE INDEX `transaction_bill_id_date_idx` ON `transaction` (`bill_id`,`date`);--> statement-breakpoint
CREATE INDEX `transaction_category_id_idx` ON `transaction` (`category_id`);--> statement-breakpoint
INSERT INTO `transaction` ("id", "household_id", "kind", "category_id", "amount", "date", "note", "created_by_id", "bill_id", "paid_deleted_bill", "created_at", "updated_at") SELECT "id", "household_id", 'spend', "category_id", "amount", "date", "note", "created_by_id", "bill_id", "paid_deleted_bill", "created_at", "updated_at" FROM `spend`;--> statement-breakpoint
INSERT INTO `transaction` ("id", "household_id", "kind", "amount", "date", "note", "created_by_id", "created_at", "updated_at") SELECT "id", "household_id", 'income', "amount", "date", "note", "created_by_id", "created_at", "updated_at" FROM `income`;--> statement-breakpoint
DROP TABLE `income`;--> statement-breakpoint
DROP TABLE `spend`;
DROP TRIGGER `period_no_overlap_insert`;
--> statement-breakpoint
DROP TRIGGER `period_no_overlap_update`;
--> statement-breakpoint
ALTER TABLE `period` RENAME TO `budget`;
--> statement-breakpoint
DROP INDEX `period_household_id_start_date_idx`;
--> statement-breakpoint
CREATE INDEX `budget_household_id_start_date_idx` ON `budget` (`household_id`,`start_date`);
--> statement-breakpoint
CREATE TABLE `budget_limit` (
	`budget_id` text NOT NULL,
	`category_id` text NOT NULL,
	`amount` integer NOT NULL,
	PRIMARY KEY(`budget_id`, `category_id`),
	FOREIGN KEY (`budget_id`) REFERENCES `budget`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`category_id`) REFERENCES `category`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "budget_limit_amount_positive" CHECK("budget_limit"."amount" > 0)
);
--> statement-breakpoint
INSERT INTO `budget_limit` (`budget_id`, `category_id`, `amount`)
SELECT `period_id`, `category_id`, `amount` FROM `period_limit`;
--> statement-breakpoint
DROP TABLE `period_limit`;
--> statement-breakpoint
CREATE INDEX `budget_limit_category_id_idx` ON `budget_limit` (`category_id`);
--> statement-breakpoint
CREATE TABLE `budget_bill` (
	`budget_id` text NOT NULL,
	`bill_id` text NOT NULL,
	`amount` integer,
	PRIMARY KEY(`budget_id`, `bill_id`),
	FOREIGN KEY (`budget_id`) REFERENCES `budget`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`bill_id`) REFERENCES `bill`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "budget_bill_amount_positive" CHECK("budget_bill"."amount" is null or "budget_bill"."amount" > 0)
);
--> statement-breakpoint
INSERT INTO `budget_bill` (`budget_id`, `bill_id`, `amount`)
SELECT `period_id`, `bill_id`, `amount` FROM `period_bill`;
--> statement-breakpoint
DROP TABLE `period_bill`;
--> statement-breakpoint
CREATE INDEX `budget_bill_bill_id_idx` ON `budget_bill` (`bill_id`);
--> statement-breakpoint
-- Two people can save a budget at the same time, so only the write itself can tell if the dates
-- are free. Both dates are inclusive. SQLite drops these with the table: a migration that
-- rebuilds `budget` has to create them again.
CREATE TRIGGER `budget_no_overlap_insert` BEFORE INSERT ON `budget`
WHEN EXISTS (
	SELECT 1 FROM `budget`
	WHERE `household_id` = NEW.`household_id` AND `start_date` <= NEW.`end_date` AND `end_date` >= NEW.`start_date`
)
BEGIN
	SELECT RAISE(ABORT, 'budgets overlap');
END;
--> statement-breakpoint
CREATE TRIGGER `budget_no_overlap_update` BEFORE UPDATE ON `budget`
WHEN EXISTS (
	SELECT 1 FROM `budget`
	WHERE `household_id` = NEW.`household_id` AND `id` <> OLD.`id` AND `start_date` <= NEW.`end_date` AND `end_date` >= NEW.`start_date`
)
BEGIN
	SELECT RAISE(ABORT, 'budgets overlap');
END;

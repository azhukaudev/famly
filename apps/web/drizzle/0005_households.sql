ALTER TABLE `family` RENAME TO `household`;
--> statement-breakpoint
ALTER TABLE `family_member` RENAME TO `household_member`;
--> statement-breakpoint
ALTER TABLE `household_member` RENAME COLUMN `family_id` TO `household_id`;
--> statement-breakpoint
ALTER TABLE `category` RENAME COLUMN `family_id` TO `household_id`;
--> statement-breakpoint
ALTER TABLE `spend` RENAME COLUMN `family_id` TO `household_id`;
--> statement-breakpoint
ALTER TABLE `income` RENAME COLUMN `family_id` TO `household_id`;
--> statement-breakpoint
ALTER TABLE `period` RENAME COLUMN `family_id` TO `household_id`;
--> statement-breakpoint
ALTER TABLE `bill` RENAME COLUMN `family_id` TO `household_id`;
--> statement-breakpoint
DROP INDEX `family_invite_code_unique`;
--> statement-breakpoint
CREATE UNIQUE INDEX `household_invite_code_unique` ON `household` (`invite_code`);
--> statement-breakpoint
DROP INDEX `family_member_family_id_idx`;
--> statement-breakpoint
CREATE INDEX `household_member_household_id_idx` ON `household_member` (`household_id`);
--> statement-breakpoint
DROP INDEX `category_family_id_name_idx`;
--> statement-breakpoint
CREATE UNIQUE INDEX `category_household_id_name_idx` ON `category` (`household_id`,`name`);
--> statement-breakpoint
DROP INDEX `spend_family_id_date_idx`;
--> statement-breakpoint
CREATE INDEX `spend_household_id_date_idx` ON `spend` (`household_id`,`date`);
--> statement-breakpoint
DROP INDEX `income_family_id_date_idx`;
--> statement-breakpoint
CREATE INDEX `income_household_id_date_idx` ON `income` (`household_id`,`date`);
--> statement-breakpoint
DROP INDEX `period_family_id_start_date_idx`;
--> statement-breakpoint
CREATE INDEX `period_household_id_start_date_idx` ON `period` (`household_id`,`start_date`);
--> statement-breakpoint
DROP INDEX `bill_family_id_name_idx`;
--> statement-breakpoint
CREATE UNIQUE INDEX `bill_household_id_name_idx` ON `bill` (`household_id`,`name`);
-- Two people can save a period at the same time, so only the write itself can tell if the dates
-- are free. Both dates are inclusive. SQLite drops these with the table: a migration that
-- rebuilds `period` has to create them again.
CREATE TRIGGER `period_no_overlap_insert` BEFORE INSERT ON `period`
WHEN EXISTS (
	SELECT 1 FROM `period`
	WHERE `family_id` = NEW.`family_id` AND `start_date` <= NEW.`end_date` AND `end_date` >= NEW.`start_date`
)
BEGIN
	SELECT RAISE(ABORT, 'periods overlap');
END;
--> statement-breakpoint
CREATE TRIGGER `period_no_overlap_update` BEFORE UPDATE ON `period`
WHEN EXISTS (
	SELECT 1 FROM `period`
	WHERE `family_id` = NEW.`family_id` AND `id` <> OLD.`id` AND `start_date` <= NEW.`end_date` AND `end_date` >= NEW.`start_date`
)
BEGIN
	SELECT RAISE(ABORT, 'periods overlap');
END;

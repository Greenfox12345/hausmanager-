ALTER TABLE `balance_entries` ADD `sourceLabel` varchar(1000);--> statement-breakpoint
ALTER TABLE `balance_entries` ADD `completionComment` text;--> statement-breakpoint
ALTER TABLE `balance_entries` ADD `sourceActivityId` int;
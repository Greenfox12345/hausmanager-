CREATE TABLE `balance_settlements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`householdId` int NOT NULL,
	`payerMemberId` int NOT NULL,
	`payerMemberName` varchar(255) NOT NULL,
	`recipientMemberId` int NOT NULL,
	`recipientMemberName` varchar(255) NOT NULL,
	`recordedByMemberId` int NOT NULL,
	`amount` decimal(12,2) NOT NULL,
	`description` text NOT NULL,
	`occurredAt` datetime(3) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`requestId` varchar(36) NOT NULL,
	`deletedAt` timestamp,
	CONSTRAINT `balance_settlements_id` PRIMARY KEY(`id`),
	CONSTRAINT `balance_settlements_requestId_unique` UNIQUE(`requestId`)
);
--> statement-breakpoint
ALTER TABLE `balance_settlements` ADD CONSTRAINT `balance_settlements_householdId_households_id_fk` FOREIGN KEY (`householdId`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `balance_settlements_household_idx` ON `balance_settlements` (`householdId`);
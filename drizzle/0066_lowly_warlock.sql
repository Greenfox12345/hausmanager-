CREATE TABLE `garden_beds` (
	`id` int AUTO_INCREMENT NOT NULL,
	`householdId` int NOT NULL,
	`name` varchar(160) NOT NULL,
	`bedType` enum('ground','raised','hugelkultur','permaculture') NOT NULL,
	`lengthCm` int,
	`widthCm` int,
	`heightCm` int,
	`sunExposure` enum('full_sun','partial_sun','shade') NOT NULL DEFAULT 'partial_sun',
	`soilDescription` text,
	`locationDescription` varchar(255),
	`permacultureNotes` text,
	`isArchived` boolean NOT NULL DEFAULT false,
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `garden_beds_id` PRIMARY KEY(`id`),
	CONSTRAINT `garden_beds_household_name_unique` UNIQUE(`householdId`,`name`)
);
--> statement-breakpoint
CREATE TABLE `garden_care_tasks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`householdId` int NOT NULL,
	`gardenBedId` int,
	`gardenPlantingId` int,
	`taskType` enum('sow','plant','water','mulch','fertilize','weed','harvest','observe') NOT NULL,
	`title` varchar(255) NOT NULL,
	`dueDate` timestamp,
	`isCompleted` boolean NOT NULL DEFAULT false,
	`notes` text,
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `garden_care_tasks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `garden_companion_rules` (
	`id` int AUTO_INCREMENT NOT NULL,
	`householdId` int NOT NULL,
	`sourcePlantId` int NOT NULL,
	`targetPlantId` int NOT NULL,
	`relation` enum('beneficial','avoid','neutral') NOT NULL,
	`note` text,
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `garden_companion_rules_id` PRIMARY KEY(`id`),
	CONSTRAINT `garden_companion_rule_unique` UNIQUE(`householdId`,`sourcePlantId`,`targetPlantId`)
);
--> statement-breakpoint
CREATE TABLE `garden_plantings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`householdId` int NOT NULL,
	`gardenBedId` int NOT NULL,
	`gardenPlantId` int NOT NULL,
	`displayName` varchar(255),
	`quantity` int NOT NULL DEFAULT 1,
	`positionX` int,
	`positionY` int,
	`footprintKind` enum('plant','area','field') NOT NULL DEFAULT 'plant',
	`footprintWidthCm` int,
	`footprintHeightCm` int,
	`footprintAreaCm2` int,
	`rowSpacingCm` int,
	`lengthSpacingCm` int,
	`rotationDegrees` int NOT NULL DEFAULT 0,
	`plantedAt` timestamp,
	`plannedFor` timestamp,
	`harvestStartDays` int,
	`harvestEndDays` int,
	`firstHarvestAt` timestamp,
	`expectedHarvestAt` timestamp,
	`status` enum('planned','sown','planted','harvested','removed') NOT NULL DEFAULT 'planned',
	`notes` text,
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `garden_plantings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `garden_plants` (
	`id` int AUTO_INCREMENT NOT NULL,
	`householdId` int NOT NULL,
	`parentPlantId` int,
	`name` varchar(160) NOT NULL,
	`botanicalFamily` varchar(120),
	`plantType` enum('vegetable','herb','flower','fruit','green_manure','other') NOT NULL DEFAULT 'vegetable',
	`description` text,
	`photoUrl` text,
	`preferredSun` enum('full_sun','partial_sun','shade','flexible'),
	`soilRequirements` text,
	`waterNeeds` enum('low','medium','high'),
	`minimumAreaCm2` int,
	`minimumWidthCm` int,
	`minimumLengthCm` int,
	`maturityStartDays` int,
	`maturityEndDays` int,
	`sowingMonths` json,
	`plantingMonths` json,
	`harvestMonths` json,
	`careNotes` text,
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `garden_plants_id` PRIMARY KEY(`id`),
	CONSTRAINT `garden_plants_household_name_unique` UNIQUE(`householdId`,`name`)
);
--> statement-breakpoint
CREATE TABLE `garden_seasonal_care_rules` (
	`id` int AUTO_INCREMENT NOT NULL,
	`householdId` int NOT NULL,
	`gardenPlantId` int,
	`taskType` enum('water','mulch','fertilize','weed','observe') NOT NULL,
	`months` json,
	`title` varchar(255) NOT NULL,
	`notes` text,
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `garden_seasonal_care_rules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `inventory_item_barcodes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`householdId` int NOT NULL,
	`inventoryItemId` int NOT NULL,
	`code` varchar(128) NOT NULL,
	`codeType` enum('internal','ean13','ean8','upca','upce','gtin','other') NOT NULL DEFAULT 'other',
	`isPrimary` boolean NOT NULL DEFAULT false,
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_item_barcodes_id` PRIMARY KEY(`id`),
	CONSTRAINT `inventory_item_barcodes_household_code_unique` UNIQUE(`householdId`,`code`)
);
--> statement-breakpoint
CREATE TABLE `inventory_stock_movements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`householdId` int NOT NULL,
	`inventoryItemId` int NOT NULL,
	`movementType` enum('initial','inbound','outbound','transfer','correction') NOT NULL,
	`quantity` decimal(10,3) NOT NULL,
	`sourceLocationId` int,
	`targetLocationId` int,
	`barcodeValue` varchar(128),
	`note` text,
	`reversalOfMovementId` int,
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_stock_movements_id` PRIMARY KEY(`id`),
	CONSTRAINT `stock_movement_reversal_of_unique` UNIQUE(`reversalOfMovementId`)
);
--> statement-breakpoint
CREATE TABLE `inventory_warehouse_stock` (
	`id` int AUTO_INCREMENT NOT NULL,
	`householdId` int NOT NULL,
	`inventoryItemId` int NOT NULL,
	`warehouseLocationId` int NOT NULL,
	`quantity` decimal(10,3) NOT NULL DEFAULT '0',
	`minimumStock` decimal(10,3),
	`updatedBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `inventory_warehouse_stock_id` PRIMARY KEY(`id`),
	CONSTRAINT `inventory_warehouse_stock_item_location_unique` UNIQUE(`inventoryItemId`,`warehouseLocationId`)
);
--> statement-breakpoint
CREATE TABLE `warehouse_inventory_entries` (
	`id` int AUTO_INCREMENT NOT NULL,
	`sessionId` int NOT NULL,
	`inventoryItemId` int NOT NULL,
	`warehouseLocationId` int NOT NULL,
	`expectedQuantity` decimal(10,3) NOT NULL,
	`countedQuantity` decimal(10,3),
	`countedBy` int,
	`countedAt` datetime,
	`note` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `warehouse_inventory_entries_id` PRIMARY KEY(`id`),
	CONSTRAINT `warehouse_inventory_entry_unique` UNIQUE(`sessionId`,`inventoryItemId`,`warehouseLocationId`)
);
--> statement-breakpoint
CREATE TABLE `warehouse_inventory_sessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`householdId` int NOT NULL,
	`name` varchar(160) NOT NULL,
	`status` enum('planned','active','completed','archived') NOT NULL DEFAULT 'planned',
	`startedAt` datetime,
	`completedAt` datetime,
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `warehouse_inventory_sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `warehouse_locations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`householdId` int NOT NULL,
	`parentLocationId` int,
	`name` varchar(120) NOT NULL,
	`description` text,
	`sortOrder` int NOT NULL DEFAULT 0,
	`isArchived` boolean NOT NULL DEFAULT false,
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `warehouse_locations_id` PRIMARY KEY(`id`),
	CONSTRAINT `warehouse_locations_household_name_unique` UNIQUE(`householdId`,`name`)
);
--> statement-breakpoint
CREATE TABLE `warehouse_lot_movements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`warehouseLotId` int NOT NULL,
	`stockMovementId` int,
	`quantityDelta` decimal(10,3) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `warehouse_lot_movements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `warehouse_lots` (
	`id` int AUTO_INCREMENT NOT NULL,
	`householdId` int NOT NULL,
	`inventoryItemId` int NOT NULL,
	`warehouseLocationId` int NOT NULL,
	`supplierItemId` int,
	`batchNumber` varchar(128),
	`quantity` decimal(10,3) NOT NULL DEFAULT '0',
	`receivedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`expiresAt` datetime,
	`status` enum('active','depleted','expired','archived') NOT NULL DEFAULT 'active',
	`note` text,
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `warehouse_lots_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `warehouse_member_permissions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`householdId` int NOT NULL,
	`memberId` int NOT NULL,
	`role` enum('viewer','operator','manager') NOT NULL DEFAULT 'viewer',
	`updatedBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `warehouse_member_permissions_id` PRIMARY KEY(`id`),
	CONSTRAINT `warehouse_member_permission_unique` UNIQUE(`householdId`,`memberId`)
);
--> statement-breakpoint
CREATE TABLE `warehouse_supplier_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`householdId` int NOT NULL,
	`supplierId` int NOT NULL,
	`inventoryItemId` int NOT NULL,
	`supplierSku` varchar(128),
	`productUrl` varchar(500),
	`isPreferred` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `warehouse_supplier_items_id` PRIMARY KEY(`id`),
	CONSTRAINT `warehouse_supplier_item_unique` UNIQUE(`supplierId`,`inventoryItemId`)
);
--> statement-breakpoint
CREATE TABLE `warehouse_supplier_prices` (
	`id` int AUTO_INCREMENT NOT NULL,
	`supplierItemId` int NOT NULL,
	`price` decimal(12,2) NOT NULL,
	`currency` varchar(3) NOT NULL DEFAULT 'EUR',
	`purchasedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`note` text,
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `warehouse_supplier_prices_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `warehouse_suppliers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`householdId` int NOT NULL,
	`name` varchar(160) NOT NULL,
	`contactName` varchar(160),
	`email` varchar(320),
	`phone` varchar(60),
	`website` varchar(500),
	`notes` text,
	`createdBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `warehouse_suppliers_id` PRIMARY KEY(`id`),
	CONSTRAINT `warehouse_suppliers_household_name_unique` UNIQUE(`householdId`,`name`)
);
--> statement-breakpoint
ALTER TABLE `users` ADD `betaEnabled` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `garden_beds` ADD CONSTRAINT `gardenBeds_householdId_fk` FOREIGN KEY (`householdId`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `garden_beds` ADD CONSTRAINT `gardenBeds_createdBy_fk` FOREIGN KEY (`createdBy`) REFERENCES `household_members`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `garden_care_tasks` ADD CONSTRAINT `gardenCareTasks_householdId_fk` FOREIGN KEY (`householdId`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `garden_care_tasks` ADD CONSTRAINT `gardenCareTasks_gardenBedId_fk` FOREIGN KEY (`gardenBedId`) REFERENCES `garden_beds`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `garden_care_tasks` ADD CONSTRAINT `gardenCareTasks_gardenPlantingId_fk` FOREIGN KEY (`gardenPlantingId`) REFERENCES `garden_plantings`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `garden_care_tasks` ADD CONSTRAINT `gardenCareTasks_createdBy_fk` FOREIGN KEY (`createdBy`) REFERENCES `household_members`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `garden_companion_rules` ADD CONSTRAINT `gardenCompanionRules_householdId_fk` FOREIGN KEY (`householdId`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `garden_companion_rules` ADD CONSTRAINT `gardenCompanionRules_sourcePlantId_fk` FOREIGN KEY (`sourcePlantId`) REFERENCES `garden_plants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `garden_companion_rules` ADD CONSTRAINT `gardenCompanionRules_targetPlantId_fk` FOREIGN KEY (`targetPlantId`) REFERENCES `garden_plants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `garden_companion_rules` ADD CONSTRAINT `gardenCompanionRules_createdBy_fk` FOREIGN KEY (`createdBy`) REFERENCES `household_members`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `garden_plantings` ADD CONSTRAINT `gardenPlantings_householdId_fk` FOREIGN KEY (`householdId`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `garden_plantings` ADD CONSTRAINT `gardenPlantings_gardenBedId_fk` FOREIGN KEY (`gardenBedId`) REFERENCES `garden_beds`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `garden_plantings` ADD CONSTRAINT `gardenPlantings_gardenPlantId_fk` FOREIGN KEY (`gardenPlantId`) REFERENCES `garden_plants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `garden_plantings` ADD CONSTRAINT `gardenPlantings_createdBy_fk` FOREIGN KEY (`createdBy`) REFERENCES `household_members`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `garden_plants` ADD CONSTRAINT `gardenPlants_householdId_fk` FOREIGN KEY (`householdId`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `garden_plants` ADD CONSTRAINT `gardenPlants_parentPlantId_fk` FOREIGN KEY (`parentPlantId`) REFERENCES `garden_plants`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `garden_plants` ADD CONSTRAINT `gardenPlants_createdBy_fk` FOREIGN KEY (`createdBy`) REFERENCES `household_members`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `garden_seasonal_care_rules` ADD CONSTRAINT `garden_season_rule_householdId_fk` FOREIGN KEY (`householdId`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `garden_seasonal_care_rules` ADD CONSTRAINT `garden_season_rule_gardenPlantId_fk` FOREIGN KEY (`gardenPlantId`) REFERENCES `garden_plants`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `garden_seasonal_care_rules` ADD CONSTRAINT `garden_season_rule_createdBy_fk` FOREIGN KEY (`createdBy`) REFERENCES `household_members`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_item_barcodes` ADD CONSTRAINT `item_barcode_householdId_fk` FOREIGN KEY (`householdId`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_item_barcodes` ADD CONSTRAINT `item_barcode_inventoryItemId_fk` FOREIGN KEY (`inventoryItemId`) REFERENCES `inventory_items`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_item_barcodes` ADD CONSTRAINT `item_barcode_createdBy_fk` FOREIGN KEY (`createdBy`) REFERENCES `household_members`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_stock_movements` ADD CONSTRAINT `stock_move_householdId_fk` FOREIGN KEY (`householdId`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_stock_movements` ADD CONSTRAINT `stock_move_inventoryItemId_fk` FOREIGN KEY (`inventoryItemId`) REFERENCES `inventory_items`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_stock_movements` ADD CONSTRAINT `stock_move_sourceLocationId_fk` FOREIGN KEY (`sourceLocationId`) REFERENCES `warehouse_locations`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_stock_movements` ADD CONSTRAINT `stock_move_targetLocationId_fk` FOREIGN KEY (`targetLocationId`) REFERENCES `warehouse_locations`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_stock_movements` ADD CONSTRAINT `stock_move_reversalOfMovementId_fk` FOREIGN KEY (`reversalOfMovementId`) REFERENCES `inventory_stock_movements`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_stock_movements` ADD CONSTRAINT `stock_move_createdBy_fk` FOREIGN KEY (`createdBy`) REFERENCES `household_members`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_warehouse_stock` ADD CONSTRAINT `wh_stock_householdId_fk` FOREIGN KEY (`householdId`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_warehouse_stock` ADD CONSTRAINT `wh_stock_inventoryItemId_fk` FOREIGN KEY (`inventoryItemId`) REFERENCES `inventory_items`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_warehouse_stock` ADD CONSTRAINT `wh_stock_warehouseLocationId_fk` FOREIGN KEY (`warehouseLocationId`) REFERENCES `warehouse_locations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `inventory_warehouse_stock` ADD CONSTRAINT `wh_stock_updatedBy_fk` FOREIGN KEY (`updatedBy`) REFERENCES `household_members`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_inventory_entries` ADD CONSTRAINT `wh_inv_entry_sessionId_fk` FOREIGN KEY (`sessionId`) REFERENCES `warehouse_inventory_sessions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_inventory_entries` ADD CONSTRAINT `wh_inv_entry_inventoryItemId_fk` FOREIGN KEY (`inventoryItemId`) REFERENCES `inventory_items`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_inventory_entries` ADD CONSTRAINT `wh_inv_entry_warehouseLocationId_fk` FOREIGN KEY (`warehouseLocationId`) REFERENCES `warehouse_locations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_inventory_entries` ADD CONSTRAINT `wh_inv_entry_countedBy_fk` FOREIGN KEY (`countedBy`) REFERENCES `household_members`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_inventory_sessions` ADD CONSTRAINT `wh_inv_session_householdId_fk` FOREIGN KEY (`householdId`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_inventory_sessions` ADD CONSTRAINT `wh_inv_session_createdBy_fk` FOREIGN KEY (`createdBy`) REFERENCES `household_members`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_locations` ADD CONSTRAINT `wh_location_householdId_fk` FOREIGN KEY (`householdId`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_locations` ADD CONSTRAINT `wh_location_parentLocationId_fk` FOREIGN KEY (`parentLocationId`) REFERENCES `warehouse_locations`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_locations` ADD CONSTRAINT `wh_location_createdBy_fk` FOREIGN KEY (`createdBy`) REFERENCES `household_members`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_lot_movements` ADD CONSTRAINT `wh_lot_move_warehouseLotId_fk` FOREIGN KEY (`warehouseLotId`) REFERENCES `warehouse_lots`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_lot_movements` ADD CONSTRAINT `wh_lot_move_stockMovementId_fk` FOREIGN KEY (`stockMovementId`) REFERENCES `inventory_stock_movements`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_lots` ADD CONSTRAINT `warehouseLots_householdId_fk` FOREIGN KEY (`householdId`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_lots` ADD CONSTRAINT `warehouseLots_inventoryItemId_fk` FOREIGN KEY (`inventoryItemId`) REFERENCES `inventory_items`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_lots` ADD CONSTRAINT `warehouseLots_warehouseLocationId_fk` FOREIGN KEY (`warehouseLocationId`) REFERENCES `warehouse_locations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_lots` ADD CONSTRAINT `warehouseLots_supplierItemId_fk` FOREIGN KEY (`supplierItemId`) REFERENCES `warehouse_supplier_items`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_lots` ADD CONSTRAINT `warehouseLots_createdBy_fk` FOREIGN KEY (`createdBy`) REFERENCES `household_members`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_member_permissions` ADD CONSTRAINT `wh_member_perm_householdId_fk` FOREIGN KEY (`householdId`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_member_permissions` ADD CONSTRAINT `wh_member_perm_memberId_fk` FOREIGN KEY (`memberId`) REFERENCES `household_members`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_member_permissions` ADD CONSTRAINT `wh_member_perm_updatedBy_fk` FOREIGN KEY (`updatedBy`) REFERENCES `household_members`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_supplier_items` ADD CONSTRAINT `wh_supplier_item_householdId_fk` FOREIGN KEY (`householdId`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_supplier_items` ADD CONSTRAINT `wh_supplier_item_supplierId_fk` FOREIGN KEY (`supplierId`) REFERENCES `warehouse_suppliers`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_supplier_items` ADD CONSTRAINT `wh_supplier_item_inventoryItemId_fk` FOREIGN KEY (`inventoryItemId`) REFERENCES `inventory_items`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_supplier_prices` ADD CONSTRAINT `wh_price_supplierItemId_fk` FOREIGN KEY (`supplierItemId`) REFERENCES `warehouse_supplier_items`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_supplier_prices` ADD CONSTRAINT `wh_price_createdBy_fk` FOREIGN KEY (`createdBy`) REFERENCES `household_members`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_suppliers` ADD CONSTRAINT `warehouseSuppliers_householdId_fk` FOREIGN KEY (`householdId`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `warehouse_suppliers` ADD CONSTRAINT `warehouseSuppliers_createdBy_fk` FOREIGN KEY (`createdBy`) REFERENCES `household_members`(`id`) ON DELETE set null ON UPDATE no action;

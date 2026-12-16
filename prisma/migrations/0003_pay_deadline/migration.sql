-- AlterTable
ALTER TABLE `Order` ADD COLUMN `payDeadline` DATETIME(3) NULL,
    ADD COLUMN `cartId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `Order_status_payDeadline_idx` ON `Order`(`status`, `payDeadline`);

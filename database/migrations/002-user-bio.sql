-- Allow existing profiles to omit a biography.
ALTER TABLE `user` ADD COLUMN bio VARCHAR(280) NULL DEFAULT NULL;

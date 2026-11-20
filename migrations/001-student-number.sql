ALTER TABLE normal_user
    ADD COLUMN student_number VARCHAR(80) UNIQUE AFTER user_id;

-- Store the campus identifier separately from the internal user ID.
ALTER TABLE normal_user
    ADD COLUMN student_number VARCHAR(80) UNIQUE AFTER user_id;

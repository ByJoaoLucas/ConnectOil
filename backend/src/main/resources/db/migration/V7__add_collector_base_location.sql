ALTER TABLE users ADD COLUMN base_location_address VARCHAR(255);
ALTER TABLE users ADD COLUMN base_location_city VARCHAR(100);
ALTER TABLE users ADD COLUMN base_location_state VARCHAR(2);
ALTER TABLE users ADD COLUMN base_location_zip_code VARCHAR(10);
ALTER TABLE users ADD COLUMN base_location_latitude NUMERIC(10, 8);
ALTER TABLE users ADD COLUMN base_location_longitude NUMERIC(11, 8);

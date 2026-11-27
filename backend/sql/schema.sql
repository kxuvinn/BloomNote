-- scripts/make_schema.py 로 생성됨

CREATE TABLE "Flowers" (
	flower_id VARCHAR(50) NOT NULL, 
	name VARCHAR(50) NOT NULL, 
	name_en VARCHAR(50) NOT NULL, 
	meaning VARCHAR(200) NOT NULL, 
	meaning_by_color JSON NOT NULL, 
	features TEXT NOT NULL, 
	care_info TEXT NOT NULL, 
	source VARCHAR(300) NOT NULL, 
	PRIMARY KEY (flower_id)
);

CREATE TABLE "Users" (
	user_id VARCHAR(36) NOT NULL, 
	nickname VARCHAR(50), 
	is_seller BOOLEAN NOT NULL, 
	PRIMARY KEY (user_id)
);

CREATE TABLE "Bouquets" (
	bouquet_id VARCHAR(36) NOT NULL, 
	seller_id VARCHAR(36) NOT NULL, 
	photo_url VARCHAR(500), 
	created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	status VARCHAR(10) NOT NULL, 
	care_guide TEXT, 
	PRIMARY KEY (bouquet_id), 
	FOREIGN KEY(seller_id) REFERENCES "Users" (user_id)
);

CREATE INDEX "ix_Bouquets_seller_id" ON "Bouquets" (seller_id);

CREATE TABLE "Shops" (
	shop_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	name VARCHAR(100) NOT NULL, 
	business_number VARCHAR(10) NOT NULL, 
	address VARCHAR(300) NOT NULL, 
	phone VARCHAR(20) NOT NULL, 
	PRIMARY KEY (shop_id), 
	UNIQUE (user_id), 
	FOREIGN KEY(user_id) REFERENCES "Users" (user_id)
);

CREATE TABLE "BouquetFlowers" (
	bouquet_id VARCHAR(36) NOT NULL, 
	flower_id VARCHAR(50) NOT NULL, 
	PRIMARY KEY (bouquet_id, flower_id), 
	FOREIGN KEY(bouquet_id) REFERENCES "Bouquets" (bouquet_id), 
	FOREIGN KEY(flower_id) REFERENCES "Flowers" (flower_id)
);

CREATE TABLE "FlowerRecords" (
	record_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	bouquet_id VARCHAR(36) NOT NULL, 
	title VARCHAR(100) NOT NULL, 
	giver_name VARCHAR(50), 
	received_date DATE, 
	reason VARCHAR(200), 
	memo TEXT, 
	created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (record_id), 
	FOREIGN KEY(user_id) REFERENCES "Users" (user_id), 
	FOREIGN KEY(bouquet_id) REFERENCES "Bouquets" (bouquet_id)
);

CREATE INDEX "ix_FlowerRecords_user_id" ON "FlowerRecords" (user_id);

CREATE TABLE "GiftMessages" (
	message_id VARCHAR(36) NOT NULL, 
	bouquet_id VARCHAR(36) NOT NULL, 
	content VARCHAR(200) NOT NULL, 
	PRIMARY KEY (message_id), 
	UNIQUE (bouquet_id), 
	FOREIGN KEY(bouquet_id) REFERENCES "Bouquets" (bouquet_id)
);

CREATE TABLE "QRCodes" (
	qr_id VARCHAR(36) NOT NULL, 
	bouquet_id VARCHAR(36) NOT NULL, 
	access_token VARCHAR(64) NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (qr_id), 
	UNIQUE (bouquet_id), 
	FOREIGN KEY(bouquet_id) REFERENCES "Bouquets" (bouquet_id), 
	UNIQUE (access_token)
);

CREATE TABLE "CareSchedules" (
	schedule_id VARCHAR(36) NOT NULL, 
	record_id VARCHAR(36) NOT NULL, 
	care_date DATE NOT NULL, 
	care_item VARCHAR(100) NOT NULL, 
	PRIMARY KEY (schedule_id), 
	FOREIGN KEY(record_id) REFERENCES "FlowerRecords" (record_id)
);

CREATE INDEX "ix_CareSchedules_record_id" ON "CareSchedules" (record_id);

CREATE TABLE "ChatHistory" (
	chat_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	record_id VARCHAR(36), 
	question TEXT NOT NULL, 
	answer TEXT NOT NULL, 
	sources JSON NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	PRIMARY KEY (chat_id), 
	FOREIGN KEY(user_id) REFERENCES "Users" (user_id), 
	FOREIGN KEY(record_id) REFERENCES "FlowerRecords" (record_id)
);

CREATE INDEX "ix_ChatHistory_user_id" ON "ChatHistory" (user_id);

CREATE TABLE "FlowerStatus" (
	status_id VARCHAR(36) NOT NULL, 
	record_id VARCHAR(36) NOT NULL, 
	recorded_at TIMESTAMP WITHOUT TIME ZONE NOT NULL, 
	condition VARCHAR(10) NOT NULL, 
	memo TEXT, 
	PRIMARY KEY (status_id), 
	FOREIGN KEY(record_id) REFERENCES "FlowerRecords" (record_id)
);

CREATE INDEX "ix_FlowerStatus_record_id" ON "FlowerStatus" (record_id);

CREATE TABLE "RecordImages" (
	image_id VARCHAR(36) NOT NULL, 
	record_id VARCHAR(36) NOT NULL, 
	image_url VARCHAR(500) NOT NULL, 
	PRIMARY KEY (image_id), 
	FOREIGN KEY(record_id) REFERENCES "FlowerRecords" (record_id)
);

CREATE INDEX "ix_RecordImages_record_id" ON "RecordImages" (record_id);

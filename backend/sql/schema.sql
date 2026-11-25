-- scripts/make_schema.py 로 생성됨

CREATE TABLE [Flowers] (
	flower_id VARCHAR(50) NOT NULL, 
	name NVARCHAR(50) NOT NULL, 
	name_en NVARCHAR(50) NOT NULL, 
	meaning NVARCHAR(200) NOT NULL, 
	meaning_by_color NVARCHAR(max) NOT NULL, 
	features NVARCHAR(max) NOT NULL, 
	care_info NVARCHAR(max) NOT NULL, 
	source NVARCHAR(300) NOT NULL, 
	PRIMARY KEY (flower_id)
);

CREATE TABLE [Users] (
	user_id VARCHAR(36) NOT NULL, 
	nickname NVARCHAR(50) NULL, 
	is_seller BIT NOT NULL, 
	PRIMARY KEY (user_id)
);

CREATE TABLE [Bouquets] (
	bouquet_id VARCHAR(36) NOT NULL, 
	seller_id VARCHAR(36) NOT NULL, 
	photo_url NVARCHAR(500) NULL, 
	created_at DATETIME NOT NULL, 
	status VARCHAR(10) NOT NULL, 
	care_guide NVARCHAR(max) NULL, 
	PRIMARY KEY (bouquet_id), 
	FOREIGN KEY(seller_id) REFERENCES [Users] (user_id)
);

CREATE INDEX [ix_Bouquets_seller_id] ON [Bouquets] (seller_id);

CREATE TABLE [Shops] (
	shop_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	name NVARCHAR(100) NOT NULL, 
	business_number VARCHAR(10) NOT NULL, 
	address NVARCHAR(300) NOT NULL, 
	phone VARCHAR(20) NOT NULL, 
	PRIMARY KEY (shop_id), 
	UNIQUE (user_id), 
	FOREIGN KEY(user_id) REFERENCES [Users] (user_id)
);

CREATE TABLE [BouquetFlowers] (
	bouquet_id VARCHAR(36) NOT NULL, 
	flower_id VARCHAR(50) NOT NULL, 
	PRIMARY KEY (bouquet_id, flower_id), 
	FOREIGN KEY(bouquet_id) REFERENCES [Bouquets] (bouquet_id), 
	FOREIGN KEY(flower_id) REFERENCES [Flowers] (flower_id)
);

CREATE TABLE [FlowerRecords] (
	record_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	bouquet_id VARCHAR(36) NOT NULL, 
	title NVARCHAR(100) NOT NULL, 
	giver_name NVARCHAR(50) NULL, 
	received_date DATE NULL, 
	reason NVARCHAR(200) NULL, 
	memo NVARCHAR(max) NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (record_id), 
	FOREIGN KEY(user_id) REFERENCES [Users] (user_id), 
	FOREIGN KEY(bouquet_id) REFERENCES [Bouquets] (bouquet_id)
);

CREATE INDEX [ix_FlowerRecords_user_id] ON [FlowerRecords] (user_id);

CREATE TABLE [GiftMessages] (
	message_id VARCHAR(36) NOT NULL, 
	bouquet_id VARCHAR(36) NOT NULL, 
	content NVARCHAR(200) NOT NULL, 
	PRIMARY KEY (message_id), 
	UNIQUE (bouquet_id), 
	FOREIGN KEY(bouquet_id) REFERENCES [Bouquets] (bouquet_id)
);

CREATE TABLE [QRCodes] (
	qr_id VARCHAR(36) NOT NULL, 
	bouquet_id VARCHAR(36) NOT NULL, 
	access_token VARCHAR(64) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (qr_id), 
	UNIQUE (bouquet_id), 
	FOREIGN KEY(bouquet_id) REFERENCES [Bouquets] (bouquet_id), 
	UNIQUE (access_token)
);

CREATE TABLE [CareSchedules] (
	schedule_id VARCHAR(36) NOT NULL, 
	record_id VARCHAR(36) NOT NULL, 
	care_date DATE NOT NULL, 
	care_item NVARCHAR(100) NOT NULL, 
	PRIMARY KEY (schedule_id), 
	FOREIGN KEY(record_id) REFERENCES [FlowerRecords] (record_id)
);

CREATE INDEX [ix_CareSchedules_record_id] ON [CareSchedules] (record_id);

CREATE TABLE [ChatHistory] (
	chat_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	record_id VARCHAR(36) NULL, 
	question NVARCHAR(max) NOT NULL, 
	answer NVARCHAR(max) NOT NULL, 
	sources NVARCHAR(max) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (chat_id), 
	FOREIGN KEY(user_id) REFERENCES [Users] (user_id), 
	FOREIGN KEY(record_id) REFERENCES [FlowerRecords] (record_id)
);

CREATE INDEX [ix_ChatHistory_user_id] ON [ChatHistory] (user_id);

CREATE TABLE [FlowerStatus] (
	status_id VARCHAR(36) NOT NULL, 
	record_id VARCHAR(36) NOT NULL, 
	recorded_at DATETIME NOT NULL, 
	condition VARCHAR(10) NOT NULL, 
	memo NVARCHAR(max) NULL, 
	PRIMARY KEY (status_id), 
	FOREIGN KEY(record_id) REFERENCES [FlowerRecords] (record_id)
);

CREATE INDEX [ix_FlowerStatus_record_id] ON [FlowerStatus] (record_id);

CREATE TABLE [RecordImages] (
	image_id VARCHAR(36) NOT NULL, 
	record_id VARCHAR(36) NOT NULL, 
	image_url NVARCHAR(500) NOT NULL, 
	PRIMARY KEY (image_id), 
	FOREIGN KEY(record_id) REFERENCES [FlowerRecords] (record_id)
);

CREATE INDEX [ix_RecordImages_record_id] ON [RecordImages] (record_id);

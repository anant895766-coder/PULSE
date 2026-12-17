CREATE TABLE events(id INTEGER PRIMARY KEY, event_key TEXT UNIQUE NOT NULL, session INTEGER, day TEXT, region TEXT, device TEXT, stage TEXT, status TEXT, ms INTEGER, detail TEXT);
--> statement-breakpoint
CREATE INDEX stages ON events(stage,status,day);
--> statement-breakpoint
CREATE INDEX sessions ON events(session,id);
--> statement-breakpoint
CREATE INDEX states ON events(status,region,device);
--> statement-breakpoint
CREATE INDEX dates ON events(day);
--> statement-breakpoint
CREATE VIRTUAL TABLE docs USING fts5(detail,stage,tokenize='porter unicode61');
--> statement-breakpoint
CREATE INDEX stage_latency ON events(stage,device,ms);

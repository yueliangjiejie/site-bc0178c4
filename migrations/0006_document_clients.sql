-- Studio labels are separate from document content and remain readable after cancellation.
CREATE TABLE IF NOT EXISTS document_clients (
  document_id TEXT PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,
  client TEXT NOT NULL
);

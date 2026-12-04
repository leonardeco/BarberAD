-- Al agendar desde la app, el servicio, el cliente y el WhatsApp son opcionales.
ALTER TABLE appointments ALTER COLUMN service_id DROP NOT NULL;
ALTER TABLE appointments ALTER COLUMN client_id DROP NOT NULL;
-- Nombre de quien no dejó WhatsApp: sin número no se crea ficha de cliente.
ALTER TABLE appointments ADD COLUMN client_name text NOT NULL DEFAULT '' CHECK (length(client_name) <= 80);
-- Al cobrar una cita sin servicio, se anota el que se eligió.
GRANT UPDATE (service_id, service_name, list_price) ON appointments TO barberad_app;

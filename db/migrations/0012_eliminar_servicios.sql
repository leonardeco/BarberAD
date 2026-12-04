-- Un servicio eliminado sale de la carta, pero la fila se queda: los cobros y las citas la referencian.
ALTER TABLE services ADD COLUMN deleted_at timestamptz;

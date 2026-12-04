import Link from "next/link";
import { Check, UserPlus } from "lucide-react";
import { buttonClass, cardClass, quietButtonClass, inputClass } from "@/components/ui";
import type { WalkIn } from "@/server/walkins";
import { moveWalkInAction } from "./actions";
import { NewWalkIn } from "./new-walk-in";

type Option = { id: string; name: string };

// La fila de quienes llegaron sin cita. Solo se muestra en el día de hoy.
export function WalkIns({
  turns,
  services,
  barbers,
  selfId,
  owner,
}: {
  turns: WalkIn[];
  services: Option[];
  barbers: Option[];
  selfId: string;
  owner: boolean;
}) {
  const waiting = turns.filter((turn) => turn.status === "waiting").length;
  return (
    <section aria-labelledby="turnos" className="mb-8">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold" id="turnos">
          Turnos sin cita
        </h2>
        <p className="text-sm text-[#94A3B8]">{waiting === 1 ? "1 esperando" : `${waiting} esperando`}</p>
      </div>
      {turns.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-2">
          {turns.map((turn, index) => {
            const mine = turn.memberId === selfId;
            const canTouch = owner || !turn.memberId || mine;
            const who = turn.memberId ? (mine ? "contigo" : turn.memberName ? `con ${turn.memberName}` : "con otro barbero") : null;
            return (
              <li key={turn.id} className={`${cardClass} p-4`}>
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 truncate font-medium">{turn.clientName || `Turno ${index + 1}`}</p>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      turn.status === "attending" ? "bg-[#7C3AED]/30 text-[#DDD6FE]" : "bg-[#D97706]/20 text-[#FBBF24]"
                    }`}
                  >
                    {turn.status === "attending" ? "En silla" : "Esperando"}
                  </span>
                </div>
                <p className="text-sm text-[#CBD5E1]">
                  Llegó {turn.time}
                  {turn.status === "waiting" ? ` · hace ${turn.waitMin} min` : ""}
                  {turn.serviceName ? ` · ${turn.serviceName}` : ""}
                  {who ? ` · ${who}` : ""}
                </p>
                {canTouch ? (
                  <div className="mt-3 flex flex-col gap-2">
                    {turn.status === "attending" ? (
                      <Link className={buttonClass} href={`/cobrar?turno=${turn.id}`}>
                        <Check aria-hidden="true" size={18} /> Terminar y cobrar
                      </Link>
                    ) : (
                      <form action={moveWalkInAction} className="flex gap-2">
                        <input name="walkInId" type="hidden" value={turn.id} />
                        <input name="step" type="hidden" value="take" />
                        {owner && barbers.length > 1 ? (
                          <select
                            aria-label="Quién lo atiende"
                            className={`${inputClass} min-w-0 flex-1`}
                            defaultValue={turn.memberId ?? (barbers.some((b) => b.id === selfId) ? selfId : barbers[0]?.id)}
                            name="memberId"
                          >
                            {barbers.map((barber) => (
                              <option key={barber.id} value={barber.id}>
                                {barber.name}
                              </option>
                            ))}
                          </select>
                        ) : null}
                        <button className={`${buttonClass} ${owner && barbers.length > 1 ? "!w-auto shrink-0" : ""}`} type="submit">
                          Atender
                        </button>
                      </form>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      {turn.status === "attending" ? (
                        <form action={moveWalkInAction}>
                          <input name="walkInId" type="hidden" value={turn.id} />
                          <input name="step" type="hidden" value="release" />
                          <button className={`${quietButtonClass} w-full`} type="submit">
                            Volver a la fila
                          </button>
                        </form>
                      ) : null}
                      <form action={moveWalkInAction} className={turn.status === "attending" ? "" : "col-span-2"}>
                        <input name="walkInId" type="hidden" value={turn.id} />
                        <input name="step" type="hidden" value="left" />
                        <button className={`${quietButtonClass} w-full`} type="submit">
                          Se fue
                        </button>
                      </form>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      <details className={`${cardClass} group mt-2 p-4`}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between font-semibold">
          <span className="inline-flex items-center gap-2">
            <UserPlus aria-hidden="true" className="text-[#D97706]" size={18} /> Anotar a quien llegó
          </span>
          <span className="text-sm font-normal text-[#D97706] group-open:hidden">Abrir</span>
          <span className="hidden text-sm font-normal text-[#D97706] group-open:inline">Cerrar</span>
        </summary>
        <NewWalkIn barbers={owner ? barbers : barbers.filter((barber) => barber.id === selfId)} services={services} />
      </details>
    </section>
  );
}

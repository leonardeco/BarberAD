"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import { inputClass } from "./ui";

// Campo de contraseña con el ojito para ver lo que se escribió.
export function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className">) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <span className="relative block">
      <input
        {...props}
        autoCapitalize="none"
        className={`${inputClass} pr-12`}
        spellCheck={false}
        type={visible ? "text" : "password"}
      />
      <button
        aria-label={visible ? "Ocultar contraseña" : "Ver contraseña"}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 inline-flex w-12 cursor-pointer items-center justify-center rounded-r-xl text-[#94A3B8] hover:text-[#F8FAFC]"
        onClick={() => setVisible(!visible)}
        type="button"
      >
        <Icon aria-hidden="true" size={20} strokeWidth={1.75} />
      </button>
    </span>
  );
}

import { useId, useState } from "react";
import type { ComponentPropsWithoutRef } from "react";
import { Icon } from "./Icon";

type PasswordFieldProps = Omit<
  ComponentPropsWithoutRef<"input">,
  "type" | "id"
> & { label: string };

export function PasswordField({ label, ...input }: PasswordFieldProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const description = `${visible ? "Sembunyikan" : "Tampilkan"} ${label.toLowerCase()}`;
  return (
    <div className="portal-password-field">
      <label htmlFor={id}>{label}</label>
      <div className="portal-password-input">
        <input {...input} id={id} type={visible ? "text" : "password"} />
        <button
          type="button"
          aria-label={description}
          aria-controls={id}
          title={description}
          disabled={input.disabled}
          onClick={() => setVisible(!visible)}
        >
          <Icon name={visible ? "eye-off" : "eye"} />
        </button>
      </div>
    </div>
  );
}

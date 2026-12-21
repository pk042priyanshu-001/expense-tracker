import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

// A password field with a show/hide toggle.
export function PasswordInput(props) {
    const [visible, setVisible] = useState(false);

    return (
        <div className="password-input">
            <input {...props} type={visible ? "text" : "password"} />
            <button
                type="button"
                onClick={() => setVisible((v) => !v)}
                aria-label={visible ? "Hide password" : "Show password"}
                title={visible ? "Hide password" : "Show password"}
            >
                {visible ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
        </div>
    );
}

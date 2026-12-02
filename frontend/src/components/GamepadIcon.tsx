export default function GamepadIcon({size = 20}: {size?: number}) {
    return <svg className="gamepad-color" width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
        <path d="M7 5h10c2.1 0 3.3 1.4 3.8 3.7l1 5.2c.7 3.5-2.4 5.2-4.4 2.9L15.9 15H8.1l-1.5 1.8c-2 2.3-5.1.6-4.4-2.9l1-5.2C3.7 6.4 4.9 5 7 5Z" fill="#e9edf3" stroke="#b5bcc7" strokeWidth=".8"/>
        <path d="M7 5h1.5v10H8l-1.4 1.8c-2 2.3-5.1.6-4.4-2.9l1-5.2C3.7 6.4 4.9 5 7 5Z" fill="#00b8df"/>
        <path d="M17 5h-1.5v10h.5l1.4 1.8c2 2.3 5.1.6 4.4-2.9l-1-5.2C20.3 6.4 19.1 5 17 5Z" fill="#ef3340"/>
        <path d="M5.6 8v4m-2-2h4" stroke="white" strokeWidth="1.5" strokeLinecap="round"/>
        <circle cx="18.1" cy="8.8" r="1" fill="white"/><circle cx="19.5" cy="11.1" r="1" fill="white"/>
        <circle cx="10" cy="12" r="1.4" fill="#4b5563"/><circle cx="14" cy="12" r="1.4" fill="#4b5563"/>
    </svg>;
}

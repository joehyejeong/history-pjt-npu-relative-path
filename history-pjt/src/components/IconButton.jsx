import React from 'react';

const IconButton = ({
    color,
    icon,
    onClick,
    className = '',
    size = 'w-8 h-8',
    tooltip = '',
    disabled = false
}) => {
    const colorStyles = {
        blue: { backgroundColor: 'var(--button-blue)' },
        pink: { backgroundColor: 'var(--button-pink)' },
        green: { backgroundColor: 'var(--button-green)' },
        brown: { backgroundColor: 'var(--button-brown)' },
        gray: { backgroundColor: '#9CA3AF' }, // 회색
    };

    return (
        <button
            onClick={disabled ? undefined : onClick}
            disabled={disabled}
            className={`
        rounded-full 
        flex 
        items-center 
        justify-center 
        text-white 
        transition-colors 
        duration-200 
        ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}
        ${className}
      `}
            style={{
                ...colorStyles[color] || colorStyles.blue,
                width: '45px',
                height: '36px'
            }}
            title={tooltip}
        >
            {icon}
        </button>
    );
};

export default IconButton;

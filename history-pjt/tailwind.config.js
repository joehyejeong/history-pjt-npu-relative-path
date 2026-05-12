/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                'bg-yellow': 'var(--bg-yellow)',
                'bg-dark-yellow': 'var(--bg-dark-yellow)',
                'bg-chat-beige': 'var(--bg-chat-beige)',
                'question-beige': 'var(--question-beige)',
                'point-orange': 'var(--point-orange)',
                'title-beige': 'var(--title-beige)',
                'point-light-yellow': 'var(--point-light-yellow)',
                'button-blue': 'var(--button-blue)',
                'button-pink': 'var(--button-pink)',
                'button-green': 'var(--button-green)',
                'button-brown': 'var(--button-brown)',
                'point-green': 'var(--point-green)',
                'point-gray': 'var(--point-gray)',
                'point-red': 'var(--point-red)',
            },
            fontFamily: {
                'sans': ['Noto Sans KR', 'sans-serif'],
            },
        },
    },
    plugins: [],
}

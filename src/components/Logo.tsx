// 김이 오르는 밥공기. 색은 부모의 글자색(currentColor)을 따른다.
export default function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M9.5 2.5c-.8 1 .8 1.5 0 2.5M14.5 2.5c-.8 1 .8 1.5 0 2.5" />
      <path d="M5.5 12a6.5 4.5 0 0 1 13 0" />
      <path d="M3 12h18a9 9 0 0 1-18 0Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

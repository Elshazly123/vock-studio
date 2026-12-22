// Decorative, no images or interactive surface; season selectors control visibility.
export default function FestiveHat({variant}:{variant:"logo"|"whatsapp"}){
 return <span aria-hidden="true" className={`vock-festive-hat vock-festive-hat--${variant}`}>
  <span className="vock-hat-crown"/><span className="vock-hat-brim"/><span className="vock-hat-pom"/>
 </span>;
}

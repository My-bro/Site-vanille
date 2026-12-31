import { Dots } from "@/components/dots";
import { Photo } from "@/components/photo";

const steps = [
  { photo: "pollinisation", title: "Marier la fleur", time: "Un seul jour", text: "Une pointe de bois soulève la fine membrane qui sépare le pollen du pistil, le pouce les rapproche. Le geste vient d'Edmond Albius, enfant esclave à La Réunion, en 1841." },
  { photo: "gousses-vertes", title: "Attendre", time: "8 à 9 mois", text: "La gousse grandit sur la liane. Verte, elle ne sent rien encore. Autrefois, chaque famille y piquait son motif avec un petit outil de bois garni de pointes." },
  { photo: "recolte", title: "Échauder", time: "3 minutes à 65 °C", text: "Un bain d'eau chaude arrête la vie de la gousse et réveille les enzymes qui feront la vanilline." },
  { photo: "gousses-longues", title: "Étuver, sécher", time: "2 à 3 mois", text: "Un à deux jours au chaud sous des couvertures, puis le soleil du matin et l'ombre des claies, jour après jour. La gousse brunit et s'assouplit." },
  { photo: "gousses-hero", title: "Affiner", time: "Plusieurs mois", text: "Rangées en malles de bois, les gousses finissent de développer leur parfum. On les trie ensuite une à une, au toucher et à l'œil." },
];

export function Story() {
  return (
    <section className="rail-scope overflow-hidden bg-primary py-16 text-white md:py-28">
      <h2 className="title shell text-4xl md:text-6xl">Plus d&apos;un an pour une gousse</h2>
      <ol className="rail rail-timeline shell mt-8 gap-4 md:mt-12 md:gap-8" tabIndex={0} aria-label="Les étapes de préparation">
        {steps.map((step, index) => (
          <li key={step.title} className="w-[82vw] max-w-104 scroll-ml-5">
            <div className="relative">
              <Photo name={step.photo} sizes="(min-width: 768px) 26rem, 82vw" className="aspect-[4/5] w-full rounded-lg" />
              <Dots text={String(index + 1)} className="absolute top-4 left-4 h-16 text-white" />
            </div>
            <h3 className="title mt-5 text-3xl">{step.title}</h3>
            <p className="mt-1 font-semibold text-[#dcb896]">{step.time}</p>
            <p className="mt-2 leading-relaxed text-white/80">{step.text}</p>
          </li>
        ))}
      </ol>
      <div className="shell mt-8"><div className="h-0.5 overflow-hidden rounded-full bg-white/20"><div className="rail-progress h-full origin-left bg-white" /></div></div>
    </section>
  );
}

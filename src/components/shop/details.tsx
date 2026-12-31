import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

export function Details({ items, open }: { items: { title: string; content: React.ReactNode }[]; open?: string }) {
  return (
    <Accordion type="single" collapsible defaultValue={open} className="border-t">
      {items.map((item) => (
        <AccordionItem key={item.title} value={item.title}>
          <AccordionTrigger className="min-h-14 items-center text-base font-semibold hover:no-underline">{item.title}</AccordionTrigger>
          <AccordionContent className="pb-5 text-base leading-relaxed text-muted-foreground">{item.content}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}

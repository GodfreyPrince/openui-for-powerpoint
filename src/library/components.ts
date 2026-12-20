import { createLibrary, defineComponent } from "@openuidev/lang-core";
import { z } from "zod/v4";

const noopComponent = () => null;

export const Stack = defineComponent({
  name: "Stack",
  props: z.object({
    children: z.array(z.any()),
    direction: z.enum(["vertical", "horizontal"]).optional(),
    title: z.string().optional(),
    theme: z.enum(["light", "dark"]).optional(),
    kicker: z.string().optional(),
  }),
  description:
    "Container for slides or groups of components. Top-level Stack children become slides; nested Stacks arrange items vertically or horizontally (e.g. side-by-side Metric cards).",
  component: noopComponent,
});

export const Title = defineComponent({
  name: "Title",
  props: z.object({
    text: z.string(),
    subtitle: z.string().optional(),
  }),
  description: "Slide headline with an optional muted subtitle.",
  component: noopComponent,
});

export const Text = defineComponent({
  name: "Text",
  props: z.object({
    text: z.string(),
    variant: z.enum(["body", "muted", "caption"]).optional(),
  }),
  description: "Paragraph text block rendered as a native PowerPoint text box.",
  component: noopComponent,
});

export const BoldText = defineComponent({
  name: "BoldText",
  props: z.object({
    text: z.string(),
  }),
  description: "Emphasized bold text line rendered as a native PowerPoint text box.",
  component: noopComponent,
});

export const Card = defineComponent({
  name: "Card",
  props: z.object({
    title: z.string().optional(),
    body: z.string().optional(),
    children: z.array(z.any()).optional(),
    accent: z.boolean().optional(),
    icon: z.string().optional(),
  }),
  description:
    "Surface card with optional title, body, nested components, accent border, and semantic icon (e.g. 'shield-check', 'tabler:flame', 'simple-icons:stripe').",
  component: noopComponent,
});

export const Callout = defineComponent({
  name: "Callout",
  props: z.object({
    text: z.string(),
    title: z.string().optional(),
    tone: z.enum(["info", "success", "warning"]).optional(),
    icon: z.string().optional(),
  }),
  description:
    "Highlighted callout banner with semantic left accent bar and crisp vector icon.",
  component: noopComponent,
});

export const Metric = defineComponent({
  name: "Metric",
  props: z.object({
    label: z.string(),
    value: z.string(),
    delta: z.string().optional(),
    trend: z.enum(["up", "down", "neutral"]).optional(),
    icon: z.string().optional(),
  }),
  description:
    "KPI metric card displaying a label, large hero number, trend badge, and optional Lucide/Tabler/Phosphor icon.",
  component: noopComponent,
});

export const Table = defineComponent({
  name: "Table",
  props: z.object({
    headers: z.array(z.string()),
    rows: z.array(z.array(z.string())).optional(),
    caption: z.string().optional(),
  }),
  description: "Native PowerPoint table with styled header row and hairline-ruled data rows.",
  component: noopComponent,
});

export const BarChart = defineComponent({
  name: "BarChart",
  props: z.object({
    labels: z.array(z.string()),
    values: z.array(z.number()),
    title: z.string().optional(),
    unit: z.string().optional(),
  }),
  description: "Native-shape column or horizontal bar chart with labels and numeric values.",
  component: noopComponent,
});

export const LineChart = defineComponent({
  name: "LineChart",
  props: z.object({
    labels: z.array(z.string()),
    values: z.array(z.number()),
    title: z.string().optional(),
    unit: z.string().optional(),
  }),
  description: "Native-shape trend chart with gridlines, markers, and value callouts.",
  component: noopComponent,
});

export const List = defineComponent({
  name: "List",
  props: z.object({
    items: z.array(z.string()),
    ordered: z.boolean().optional(),
  }),
  description: "Bulleted or numbered list rendered as native PowerPoint shapes.",
  component: noopComponent,
});

export const Steps = defineComponent({
  name: "Steps",
  props: z.object({
    items: z.array(z.string()),
  }),
  description: "Horizontal sequence of native chevron shapes representing roadmap or process steps.",
  component: noopComponent,
});

export const Divider = defineComponent({
  name: "Divider",
  props: z.object({}),
  description: "Subtle horizontal divider line.",
  component: noopComponent,
});

export const Image = defineComponent({
  name: "Image",
  props: z.object({
    alt: z.string(),
    caption: z.string().optional(),
  }),
  description: "Image placeholder box labeled with alt text and optional caption.",
  component: noopComponent,
});

export const Button = defineComponent({
  name: "Button",
  props: z.object({
    label: z.string(),
    action: z.string().optional(),
    icon: z.string().optional(),
  }),
  description:
    "Interactive button rendered as a styled shape with optional vector icon and action details in speaker notes.",
  component: noopComponent,
});

export const Input = defineComponent({
  name: "Input",
  props: z.object({
    label: z.string(),
    placeholder: z.string().optional(),
  }),
  description: "Interactive input fallback: rendered as a labeled field shape with details in speaker notes.",
  component: noopComponent,
});

export const Form = defineComponent({
  name: "Form",
  props: z.object({
    title: z.string(),
    fields: z.array(z.string()).optional(),
    submitLabel: z.string().optional(),
  }),
  description: "Interactive form fallback: rendered as a structured card shape with action notes in speaker notes.",
  component: noopComponent,
});

export const powerPointLibrary = createLibrary({
  root: "Stack",
  components: [
    Stack,
    Title,
    Text,
    BoldText,
    Card,
    Callout,
    Metric,
    Table,
    BarChart,
    LineChart,
    List,
    Steps,
    Divider,
    Image,
    Button,
    Input,
    Form,
  ],
  componentGroups: [
    {
      name: "Layout",
      components: ["Stack", "Card", "Callout", "Divider"],
    },
    {
      name: "Typography & Lists",
      components: ["Title", "Text", "BoldText", "List", "Steps"],
    },
    {
      name: "Data & Visuals",
      components: ["Metric", "Table", "BarChart", "LineChart", "Image"],
    },
    {
      name: "Interactive Fallbacks",
      components: ["Button", "Input", "Form"],
      notes: [
        "Slides are static presentation canvases; interactive controls render as labeled shapes and log their action in speaker notes.",
      ],
    },
  ],
});

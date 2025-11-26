import * as React from "react";
import { cn } from "@/lib/utils";

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  onValueChange?: (value: string) => void;
}

const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, children, onValueChange, ...props }, ref) => {
    const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
      if (onValueChange) onValueChange(e.target.value);
      if (props.onChange) props.onChange(e as any);
    };

    return (
      <select
        className={cn(
          "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        ref={ref}
        onChange={handleChange}
        value={props.value}
        {...props}
      >
        {children}
      </select>
    );
  }
);
Select.displayName = "Select";

export const SelectItem = ({ value, children }: { value: string; children?: React.ReactNode }) => {
  return <option value={value}>{children}</option>;
};

export const SelectTrigger: React.FC = () => null;

export const SelectValue: React.FC<{ placeholder?: string }> = () => null;

export const SelectContent = ({ children }: { children?: React.ReactNode }) => <>{children}</>;

export { Select };
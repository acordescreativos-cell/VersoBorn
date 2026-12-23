interface PayPalDonateButtonProps {
  compact?: boolean;
}

export function PayPalDonateButton({ compact = false }: PayPalDonateButtonProps) {
  return (
    <div
      className={`flex flex-col items-center text-center ${
        compact ? 'gap-2' : 'gap-2.5 pt-3 border-t border-[#F4C96B]/18'
      }`}
    >
      <p className="text-xs text-[#D4DAEE] leading-snug">
        Apoya este proyecto con una donación voluntaria
      </p>
      <form
        action="https://www.paypal.com/donate"
        method="post"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center justify-center"
      >
        <input type="hidden" name="hosted_button_id" value="73854YTLXC48Y" />
        <input
          type="image"
          src="https://www.paypalobjects.com/en_US/i/btn/btn_donateCC_LG.gif"
          name="submit"
          title="PayPal - The safer, easier way to pay online!"
          alt="Donate with PayPal button"
          className="h-11 w-auto cursor-pointer rounded-md transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC323C]"
        />
        <img
          alt=""
          src="https://www.paypal.com/en_SV/i/scr/pixel.gif"
          width={1}
          height={1}
          className="sr-only"
        />
      </form>
    </div>
  );
}

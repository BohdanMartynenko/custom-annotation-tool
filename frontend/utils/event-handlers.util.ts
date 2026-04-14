const TOGGLE_ICON_SELECTOR = '.toggle-icon';

export class EventHandlerRegistry {
  private eventListeners: Array<{
    element: HTMLElement;
    type: string;
    listener: EventListener;
    options?: boolean | AddEventListenerOptions;
  }> = [];

  register(
    element: HTMLElement,
    type: string,
    listener: EventListener,
    options?: boolean | AddEventListenerOptions
  ): void {
    element.addEventListener(type, listener, options);
    this.eventListeners.push({ element, type, listener, options });
  }

  cleanup(): void {
    this.eventListeners.forEach(({ element, type, listener, options }) => {
      element.removeEventListener(type, listener, options);
    });
    this.eventListeners = [];
  }
}

function toggleSummaryHeader(summaryHeader: HTMLElement): void {
  const wrapper = summaryHeader.nextElementSibling as HTMLElement | null;
  const icon = summaryHeader.querySelector(TOGGLE_ICON_SELECTOR);

  if (wrapper && wrapper.classList.contains('summary-content-wrapper') && icon) {
    const isClosed = wrapper.style.display === 'none' || !wrapper.style.display;
    wrapper.style.display = isClosed ? 'block' : 'none';
    (icon as HTMLElement).textContent = isClosed ? '▼' : '▶';

    if (isClosed) {
      summaryHeader.classList.add('expanded');
    } else {
      summaryHeader.classList.remove('expanded');
    }
  }
}

function toggleAllSections(summary: Element, isExpandAll: boolean): void {
  const allContents = summary.querySelectorAll('.section-content');
  const allHeaders = summary.querySelectorAll('.section-header-toggle');
  const allIcons = summary.querySelectorAll(TOGGLE_ICON_SELECTOR);

  allContents.forEach((content: Element) => {
    (content as HTMLElement).style.display = isExpandAll ? 'block' : 'none';
  });

  allHeaders.forEach((header: Element) => {
    if (isExpandAll) {
      header.classList.add('expanded');
    } else {
      header.classList.remove('expanded');
    }
  });

  allIcons.forEach((icon: Element) => {
    (icon as HTMLElement).textContent = isExpandAll ? '▼' : '▶';
  });
}

function handleToggleAllButton(toggleAllButton: HTMLElement): void {
  const summary = toggleAllButton.closest('.business-idea-summary');
  if (!summary) {
    return;
  }

  const isExpandAll = toggleAllButton.textContent?.trim() === 'Expand All';
  toggleAllSections(summary, isExpandAll);
  toggleAllButton.textContent = isExpandAll ? 'Collapse All' : 'Expand All';
}

function toggleSectionHeader(sectionHeader: HTMLElement): void {
  const content = sectionHeader.nextElementSibling as HTMLElement | null;
  const icon = sectionHeader.querySelector(TOGGLE_ICON_SELECTOR);

  if (content && icon) {
    const isClosed = content.style.display === 'none' || !content.style.display;
    content.style.display = isClosed ? 'block' : 'none';
    (icon as HTMLElement).textContent = isClosed ? '▼' : '▶';

    if (isClosed) {
      sectionHeader.classList.add('expanded');
    } else {
      sectionHeader.classList.remove('expanded');
    }
  }
}

export function handleBusinessIdeaSummaryClick(event: Event, target: HTMLElement): boolean {
  const summaryHeader = target.closest('.summary-header-toggle');
  if (summaryHeader) {
    event.preventDefault();
    event.stopPropagation();
    toggleSummaryHeader(summaryHeader as HTMLElement);
    return true;
  }

  const toggleAllButton = target.closest('.summary-toggle-all');
  if (toggleAllButton) {
    event.preventDefault();
    event.stopPropagation();
    handleToggleAllButton(toggleAllButton as HTMLElement);
    return true;
  }

  const sectionHeader = target.closest('.section-header-toggle');
  if (sectionHeader && !(sectionHeader as HTMLElement).classList.contains('summary-header-toggle')) {
    event.preventDefault();
    event.stopPropagation();
    toggleSectionHeader(sectionHeader as HTMLElement);
    return true;
  }

  return false;
}

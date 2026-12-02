-- Generated course summaries aligned to CHED CMO No. 25, s. 2015 (computing
-- programs), CMO No. 20, s. 2013 (general education), and CMO No. 40, s. 2021
-- (tertiary physical education/PATHFIT). These are catalog summaries, not
-- approved syllabi. Existing nonblank descriptions and assignments are kept.
UPDATE courses
SET description = CASE course_code
  WHEN 'COSC 101' THEN 'Introduces the representation and processing of visual information through computer graphics. Students apply geometric transformations, modeling, rendering, color, lighting, and graphics tools to develop and evaluate visual-computing solutions.'
  WHEN 'COSC 100' THEN 'Studies finite automata, regular expressions, grammars, and formal languages used to describe computational problems. Students analyze language recognition and the limits of computation through formal models.'
  WHEN 'COSC 105' THEN 'Introduces intelligent systems and the computational methods used to solve problems that require reasoning, search, learning, or decision-making. Students design and evaluate appropriate approaches for representative applications.'
  WHEN 'COSC 111' THEN 'Explores Internet of Things concepts, connected devices, sensors, communication protocols, and application design. Students integrate hardware and software components and consider data protection, reliability, and security.'
  WHEN 'COSC 200A' THEN 'Guides students in defining a computing research or development problem, reviewing relevant literature, selecting an appropriate methodology, and preparing a technically sound thesis proposal.'
  WHEN 'COSC 21' THEN 'Develops object-oriented problem solving through classes, objects, encapsulation, inheritance, polymorphism, and abstraction. Students design, implement, test, and document modular programs using these principles.'
  WHEN 'COSC 22' THEN 'Covers linear and nonlinear data structures, algorithm design, searching, sorting, and complexity analysis. Students select and implement efficient methods for solving computational problems.'
  WHEN 'COSC 50' THEN 'Introduces the mathematical structures used in computing, including logic, sets, relations, functions, proof techniques, counting, and graphs. Students use these concepts to model problems and reason about algorithms.'
  WHEN 'COSC 55' THEN 'Extends discrete mathematics with advanced counting, recurrence relations, graph theory, trees, Boolean algebra, and combinatorial reasoning. Emphasis is placed on applying formal models to computing problems.'
  WHEN 'COSC 60' THEN 'Introduces digital systems through number representations, Boolean algebra, logic gates, combinational circuits, and sequential circuits. Students analyze and design basic digital logic components.'
  WHEN 'COSC 75' THEN 'Covers software development processes from requirements analysis and design through implementation, testing, deployment, and maintenance. Students apply quality practices, documentation, teamwork, and project management to a software project.'
  WHEN 'COSC 80' THEN 'Examines operating-system concepts including processes, threads, scheduling, synchronization, memory, file systems, and protection. Students relate these mechanisms to the efficient and secure operation of computing systems.'
  WHEN 'COSC 85' THEN 'Introduces computer-network architecture, communication protocols, addressing, routing, common services, and network security. Students analyze network behavior and use standard tools to configure and troubleshoot basic networks.'
  WHEN 'CvSU 101' THEN 'Orients students to the university’s mission, academic policies, student services, community responsibilities, and campus resources. Students develop practical strategies for academic participation, personal responsibility, and civic engagement.'
  WHEN 'DCIT 20' THEN 'Builds foundational programming skills through algorithmic thinking, variables, data types, expressions, control structures, functions, and debugging. Students translate problem requirements into tested programs.'
  WHEN 'DCIT 21' THEN 'Introduces computing systems, hardware and software, data representation, networks, algorithms, and the role of information technology in organizations and society. Students practice responsible use of computing tools and explain basic computing solutions.'
  WHEN 'DCIT 22' THEN 'Develops structured programming using variables, expressions, selection, iteration, functions, arrays, and basic file operations. Students design, implement, test, and document programs for well-defined problems.'
  WHEN 'DCIT 23' THEN 'Introduces data organization and algorithmic problem solving using lists, stacks, queues, trees, graphs, searching, and sorting. Students compare solution efficiency and implement appropriate structures for information-technology applications.'
  WHEN 'DCIT 24' THEN 'Covers data modeling, relational database concepts, normalization, SQL, transactions, and basic database security. Students design and implement a database that supports information-management requirements.'
  WHEN 'DCIT 26' THEN 'Applies contemporary application-development practices to web, mobile, and other computing environments. Students build and evaluate an application using suitable frameworks, APIs, user-centered design, testing, and selected emerging technologies.'
  WHEN 'DCIT 50' THEN 'Develops object-oriented software using classes, objects, encapsulation, inheritance, polymorphism, and abstraction. Students model a problem domain and implement reusable, tested program components.'
  WHEN 'DCIT 60' THEN 'Introduces research design and methods for information-technology problems, including literature review, research questions, data collection, analysis, and ethical practice. Students prepare a defensible research plan and communicate findings.'
  WHEN 'DCIT 65' THEN 'Examines the ethical, legal, social, and professional responsibilities of computing practitioners, including privacy, security, intellectual property, accessibility, and the effects of technology. Students apply ethical reasoning to professional case studies.'
  WHEN 'FITT 3' THEN 'Develops movement competence and fitness literacy through structured physical activities, safe exercise technique, and personal activity goals. Students monitor participation and reflect on habits that support active and healthy living.'
  WHEN 'FITT 1' THEN 'Develops fundamental movement skills, physical literacy, and safe participation in physical activity. Students practice movement patterns, assess personal fitness, and set goals that support lifelong health.'
  WHEN 'GNED 01' THEN 'Explores how mathematical ideas support everyday decisions and the interpretation of social and natural phenomena. Students use quantitative reasoning, patterns, logic, and appropriate mathematical tools to solve practical problems.'
  WHEN 'GNED 02' THEN 'Introduces ethical theories, moral reasoning, and the evaluation of choices in personal, civic, and professional contexts. Students analyze ethical issues and defend responsible courses of action.'
  WHEN 'GNED 03' THEN 'Examines personal identity and the self through philosophical, psychological, social, and cultural perspectives. Students connect these perspectives to self-understanding, relationships, well-being, and responsible participation in society.'
  WHEN 'GNED 04' THEN 'Develops historical understanding through the critical reading of primary and secondary sources about the Philippines. Students assess evidence, context, and interpretation in explaining key events and their significance to Filipino identity and society.'
  WHEN 'GNED 05' THEN 'Builds purposeful oral, written, and multimodal communication for varied audiences and contexts. Students plan, compose, present, and evaluate messages using clear organization, credible evidence, and ethical communication practices.'
  WHEN 'GNED 06' THEN 'Examines how science and technology develop within social, cultural, economic, and environmental contexts. Students assess benefits, risks, and ethical implications and use evidence-based reasoning about technology-related issues.'
  WHEN 'GNED 07' THEN 'Introduces the elements, forms, and contexts of visual, literary, performing, and other arts. Students interpret and evaluate creative works and relate artistic expression to culture, experience, and heritage.'
  WHEN 'GNED 08' THEN 'Examines globalization and its effects on people, communities, states, and institutions. Students analyze connected economic, political, cultural, and environmental issues from local, national, and global perspectives.'
  WHEN 'GNED 10' THEN 'Examines how gender is shaped by social, cultural, historical, and institutional contexts. Students analyze gender roles, identity, equality, and related issues using evidence and inclusive perspectives.'
  WHEN 'GNED 11' THEN 'Develops contextualized Filipino communication for academic, civic, and professional situations. Students interpret, compose, and present appropriate Filipino texts while considering audience, purpose, culture, and language use.'
  WHEN 'GNED 12' THEN 'Develops critical understanding of concepts and issues through Filipino language and discourse. Students interpret and communicate ideas in Filipino while considering culture, context, and the role of language in knowledge-making.'
  WHEN 'INSY 50' THEN 'Introduces the components, purposes, and organizational roles of information systems. Students analyze how people, processes, data, and technology work together to support operations, decision-making, and organizational goals.'
  WHEN 'INSY 51' THEN 'Examines organizational business processes and the information systems that support them. Students model workflows, identify information needs and process issues, and propose technology-enabled improvements.'
  WHEN 'INSY 52' THEN 'Covers systems development life-cycle activities, stakeholder requirements, process and data modeling, solution design, prototyping, and evaluation. Students produce analysis and design artifacts for an information-system problem.'
  WHEN 'INSY 53' THEN 'Covers database design and management for information systems, including conceptual and relational models, normalization, SQL, transactions, integrity, and security. Students build and query a database that meets stated organizational requirements.'
  WHEN 'INSY 55' THEN 'Covers the analysis and design of information systems, including stakeholder requirements, process and data modeling, solution architecture, prototyping, and validation. Students produce design artifacts that address an organizational need.'
  WHEN 'ITEC 110' THEN 'Covers administration and maintenance of computer systems, operating environments, user accounts, services, storage, and routine network configuration. Students apply monitoring, troubleshooting, backup, and security practices.'
  WHEN 'ITEC 111' THEN 'Applies integrated programming techniques and technologies to build software components that work together. Students use appropriate interfaces, data exchange, testing, and documentation to deliver a maintainable solution.'
  WHEN 'ITEC 116' THEN 'Examines systems integration and architecture, including component interfaces, integration patterns, data exchange, interoperability, and quality attributes. Students design and assess an architecture that meets stated requirements.'
  WHEN 'ITEC 200B' THEN 'Guides students through implementation, integration, testing, evaluation, and documentation of a capstone computing solution. Students demonstrate that the delivered system addresses the approved problem and present the results.'
  WHEN 'ITEC 55' THEN 'Introduces the hardware and software platforms that support information-technology services and applications. Students configure and compare platform environments and assess their performance, compatibility, and operational needs.'
  WHEN 'ITEC 80' THEN 'Introduces human-computer interaction principles, user research, interaction design, prototyping, and usability evaluation. Students design and assess accessible interfaces based on user needs and established usability practices.'
  WHEN 'ITEC 85' THEN 'Introduces information assurance and security concepts, including threats, vulnerabilities, risk, access control, secure practices, and incident awareness. Students assess security needs and recommend suitable safeguards for information systems.'
  WHEN 'ITEC 90' THEN 'Introduces computer-network components, layered communication, addressing, common protocols, and basic network services. Students configure and troubleshoot small networks using appropriate tools and security practices.'
  WHEN 'MATH 1' THEN 'Studies coordinate systems, lines, circles, conic sections, vectors, and their algebraic representations. Students use analytic methods and geometric models to solve and interpret mathematical problems.'
  WHEN 'MATH 3' THEN 'Introduces vectors, matrices, systems of linear equations, vector spaces, and linear transformations. Students apply linear-algebra methods to mathematical and computing problems and interpret their results.'
  WHEN 'PATHFIT 1' THEN 'Builds movement competency through fundamental movement patterns, exercise technique, and safe physical activity. Students assess their starting point, set personal activity goals, and develop habits for active and healthy living.'
  WHEN 'PATHFIT 2' THEN 'Develops exercise-based fitness through consistent technique and progressive training of fundamental movement patterns. Students plan and monitor personal physical-activity goals and apply basic principles of exercise and healthy living.'
  WHEN 'NSTP 1' THEN 'Introduces civic responsibility, national service, community needs, and the goals and components of the National Service Training Program. Students examine how informed participation and service contribute to community development.'
  ELSE description
END
WHERE description IS NULL OR TRIM(description) = '';

-- Assign names from the supplied active faculty roster. Departmental courses use
-- matching faculty; general-education courses rotate through the available demo
-- roster because it contains no dedicated general-education faculty.
UPDATE course_offerings co
JOIN courses c ON c.course_id = co.course_id
JOIN departments d ON d.department_id = c.department_id
SET co.instructor_name = CASE d.department_code
  WHEN 'CS' THEN ELT(MOD(co.offering_id - 1, 3) + 1, 'Lord Toletole', 'Bianca Manalo', 'Vincent Chua')
  WHEN 'IT' THEN ELT(MOD(co.offering_id - 1, 2) + 1, 'Amara Dela Cruz', 'Luis Romero')
  WHEN 'IS' THEN ELT(MOD(co.offering_id - 1, 3) + 1, 'Maria Elena Santos', 'Joaquin Padilla', 'Patricia Alonzo')
  ELSE ELT(MOD(co.offering_id - 1, 8) + 1,
    'Maria Elena Santos', 'Lord Toletole', 'Amara Dela Cruz', 'Joaquin Padilla',
    'Bianca Manalo', 'Luis Romero', 'Patricia Alonzo', 'Vincent Chua')
END
WHERE co.instructor_name IS NULL OR TRIM(co.instructor_name) = '';
